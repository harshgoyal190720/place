const { ObjectId } = require('mongodb');
const { getDb } = require('../../../lib/db');
const { requireUser } = require('../../../lib/jwt');
const { json, setCors, handleOptions } = require('../../../lib/http');
const { toPlain } = require('../../../lib/serialize');
const ml = require('../../../lib/ml');

module.exports = async (req, res) => {
  setCors(req, res);
  if (handleOptions(req, res)) return;
  if (req.method !== 'GET') return json(res, 405, { detail: 'Method not allowed' });

  const auth = await requireUser(req);
  if (auth.error) return json(res, auth.status, { detail: auth.error });

  const db = await getDb();
  const studentId = req.query.id;
  const student = await db.collection('students').findOne({ _id: new ObjectId(studentId) });
  if (!student) return json(res, 404, { detail: 'Student not found' });

  const companies = await db.collection('companies').find({}).toArray();
  const recs = ml.computeRecommendations(toPlain(student), companies.map(toPlain));
  // ensure ids as strings
  const serialized = recs.map(toPlain);
  return json(res, 200, serialized);
};
