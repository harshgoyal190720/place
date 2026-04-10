const { ObjectId } = require('mongodb');
const { getDb } = require('../../../lib/db');
const { requireUser } = require('../../../lib/jwt');
const { json, setCors, handleOptions } = require('../../../lib/http');
const { toPlain } = require('../../../lib/serialize');

module.exports = async (req, res) => {
  setCors(req, res);
  if (handleOptions(req, res)) return;
  if (req.method !== 'PATCH') return json(res, 405, { detail: 'Method not allowed' });

  const auth = await requireUser(req, { admin: true });
  if (auth.error) return json(res, auth.status, { detail: auth.error });

  try {
    const body = await new Promise((resolve, reject) => {
      let data = '';
      req.on('data', (chunk) => { data += chunk; });
      req.on('end', () => resolve(data));
      req.on('error', reject);
    });
    const payload = JSON.parse(body || '{}');
    const statusVal = payload.status;
    const allowed = ['applied', 'shortlisted', 'interview', 'offer', 'rejected'];
    if (!allowed.includes(statusVal)) {
      return json(res, 400, { detail: 'Invalid status' });
    }
    const db = await getDb();
    const appId = req.query.id;
    const resUpdate = await db.collection('applications').updateOne(
      { _id: new ObjectId(appId) },
      { $set: { status: statusVal } }
    );
    if (!resUpdate.matchedCount) return json(res, 404, { detail: 'Application not found' });
    const updated = await db.collection('applications').findOne({ _id: new ObjectId(appId) });
    return json(res, 200, toPlain(updated));
  } catch (err) {
    return json(res, 400, { detail: err.message });
  }
};
