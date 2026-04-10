const { getDb } = require('../../lib/db');
const { requireUser } = require('../../lib/jwt');
const { json, setCors, handleOptions } = require('../../lib/http');
const { toPlain } = require('../../lib/serialize');

module.exports = async (req, res) => {
  setCors(req, res);
  if (handleOptions(req, res)) return;

  if (req.method === 'GET') {
    const auth = await requireUser(req);
    if (auth.error) return json(res, auth.status, { detail: auth.error });
    const db = await getDb();
    const companies = await db.collection('companies').find({}).toArray();
    return json(res, 200, companies.map(toPlain));
  }

  if (req.method === 'POST') {
    const auth = await requireUser(req, { admin: true });
    if (auth.error) return json(res, auth.status, { detail: auth.error });
    const db = await getDb();
    try {
      const body = await new Promise((resolve, reject) => {
        let data = '';
        req.on('data', (chunk) => { data += chunk; });
        req.on('end', () => resolve(data));
        req.on('error', reject);
      });
      const payload = JSON.parse(body || '{}');
      const required = ['name', 'package', 'required_cgpa', 'required_skills', 'sector', 'rounds'];
      if (!required.every((f) => f in payload)) {
        return json(res, 400, { detail: 'Missing company fields' });
      }
      const result = await db.collection('companies').insertOne(payload);
      return json(res, 200, { ...payload, _id: result.insertedId.toString() });
    } catch (err) {
      return json(res, 400, { detail: err.message });
    }
  }

  return json(res, 405, { detail: 'Method not allowed' });
};
