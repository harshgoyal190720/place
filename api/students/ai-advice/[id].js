const { ObjectId } = require('mongodb');
const { getDb } = require('../../../lib/db');
const { requireUser } = require('../../../lib/jwt');
const { json, setCors, handleOptions } = require('../../../lib/http');
const { toPlain } = require('../../../lib/serialize');
const ml = require('../../../lib/ml');
const { getAdvice, fallbackAdvice } = require('../../../lib/advice');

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
  const recommendations = ml.computeRecommendations(toPlain(student), companies.map(toPlain)).slice(0, 3);

  const appsCursor = db.collection('applications').aggregate([
    { $match: { student_id: new ObjectId(studentId) } },
    { $lookup: { from: 'companies', localField: 'company_id', foreignField: '_id', as: 'company' } },
    { $unwind: '$company' }
  ]);
  const applications = [];
  for await (const doc of appsCursor) {
    applications.push({
      ...toPlain(doc),
      company: toPlain(doc.company)
    });
  }

  try {
    const advice = await getAdvice(toPlain(student), applications, recommendations);
    return json(res, 200, advice);
  } catch (err) {
    return json(res, 200, fallbackAdvice);
  }
};
