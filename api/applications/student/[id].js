const { ObjectId } = require('mongodb');
const { getDb } = require('../../../lib/db');
const { requireUser } = require('../../../lib/jwt');
const { json, setCors, handleOptions } = require('../../../lib/http');
const { toPlain } = require('../../../lib/serialize');

module.exports = async (req, res) => {
  setCors(req, res);
  if (handleOptions(req, res)) return;
  if (req.method !== 'GET') return json(res, 405, { detail: 'Method not allowed' });

  const auth = await requireUser(req);
  if (auth.error) return json(res, auth.status, { detail: auth.error });

  const db = await getDb();
  const studentId = req.query.id;
  const cursor = db.collection('applications').aggregate([
    { $match: { student_id: new ObjectId(studentId) } },
    { $lookup: { from: 'companies', localField: 'company_id', foreignField: '_id', as: 'company' } },
    { $unwind: '$company' }
  ]);

  const apps = [];
  for await (const doc of cursor) {
    const plain = toPlain(doc);
    apps.push({
      ...plain,
      company_name: doc.company?.name,
      package: doc.company?.package
    });
  }
  return json(res, 200, apps);
};
