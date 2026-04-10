const { getDb } = require('../../lib/db');
const { requireUser } = require('../../lib/jwt');
const { json, setCors, handleOptions } = require('../../lib/http');
const { toPlain } = require('../../lib/serialize');

module.exports = async (req, res) => {
  setCors(req, res);
  if (handleOptions(req, res)) return;
  if (req.method !== 'GET') return json(res, 405, { detail: 'Method not allowed' });

  const auth = await requireUser(req, { admin: true });
  if (auth.error) return json(res, auth.status, { detail: auth.error });

  const db = await getDb();
  const students = await db.collection('students').find({}).toArray();
  return json(res, 200, students.map(toPlain));
};
