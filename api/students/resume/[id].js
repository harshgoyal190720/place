const fs = require('fs');
const formidable = require('formidable');
const pdfParse = require('pdf-parse');
const { ObjectId } = require('mongodb');
const { getDb } = require('../../../lib/db');
const { requireUser } = require('../../../lib/jwt');
const { json, setCors, handleOptions } = require('../../../lib/http');

const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_BYTES || 2000000);
const TIMEOUT_MS = Number(process.env.TIMEOUT_MS || 10000);
const RESUME_EXTRACT_URL = process.env.RESUME_EXTRACT_URL;

function parseForm(req) {
  const form = formidable({ maxFileSize: MAX_UPLOAD_BYTES, multiples: false });
  return new Promise((resolve, reject) => {
    form.parse(req, (err, fields, files) => {
      if (err) return reject(err);
      resolve({ fields, files });
    });
  });
}

async function extractTextFromBuffer(buffer, filename) {
  if (RESUME_EXTRACT_URL) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const resp = await fetch(RESUME_EXTRACT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/pdf', 'X-Filename': filename || 'resume.pdf' },
        body: buffer,
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!resp.ok) throw new Error(`Extractor ${resp.status}`);
      const data = await resp.json();
      return data.text || '';
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  return Promise.race([
    pdfParse(buffer).then((r) => r.text),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Extraction timeout')), TIMEOUT_MS))
  ]);
}

module.exports = async (req, res) => {
  setCors(req, res);
  if (handleOptions(req, res)) return;
  if (req.method !== 'POST') return json(res, 405, { detail: 'Method not allowed' });

  const auth = await requireUser(req);
  if (auth.error) return json(res, auth.status, { detail: auth.error });

  const studentId = req.query.id;
  if (auth.user.role !== 'admin' && String(auth.user.student_id) !== studentId) {
    return json(res, 403, { detail: 'Not allowed' });
  }

  let fileBuffer;
  let filename = 'resume.pdf';
  try {
    const { files } = await parseForm(req);
    const file = files.file || files.resume || Object.values(files)[0];
    if (!file) return json(res, 400, { detail: 'File required' });
    filename = file.originalFilename || file.newFilename || filename;
    fileBuffer = await fs.promises.readFile(file.filepath);
    if (fileBuffer.length > MAX_UPLOAD_BYTES) {
      return json(res, 413, { detail: `File too large (max ${MAX_UPLOAD_BYTES} bytes)` });
    }
  } catch (err) {
    return json(res, 400, { detail: `Upload failed: ${err.message}` });
  }

  try {
    const text = await extractTextFromBuffer(fileBuffer, filename);
    const db = await getDb();
    await db.collection('students').updateOne(
      { _id: new ObjectId(studentId) },
      {
        $set: {
          resume_text: text,
          resume_filename: filename,
          resume_updated: new Date()
        }
      }
    );
    return json(res, 200, { message: 'Resume processed', chars: text.length });
  } catch (err) {
    return json(res, 400, { detail: `Failed to extract text: ${err.message}` });
  }
};
