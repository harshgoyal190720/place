const { ObjectId } = require('mongodb');
const { getDb } = require('../../lib/db');
const { requireUser } = require('../../lib/jwt');
const { json, setCors, handleOptions } = require('../../lib/http');
const { toPlain } = require('../../lib/serialize');

module.exports = async (req, res) => {
  setCors(req, res);
  if (handleOptions(req, res)) return;
  if (req.method !== 'GET') return json(res, 405, { detail: 'Method not allowed' });

  const auth = await requireUser(req);
  if (auth.error) return json(res, auth.status, { detail: auth.error });

  const db = await getDb();
  let student;
  if (auth.user.role === 'student' && auth.user.student_id) {
    student = await db.collection('students').findOne({ _id: new ObjectId(auth.user.student_id) });
  }
  if (!student) {
    student = await db.collection('students').findOne({ email: auth.user.email });
  }
  if (!student) return json(res, 404, { detail: 'Student profile not found' });

  return json(res, 200, toPlain(student));
};
