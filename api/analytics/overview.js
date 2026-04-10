const { getDb } = require('../../lib/db');
const { requireUser } = require('../../lib/jwt');
const { json, setCors, handleOptions } = require('../../lib/http');

module.exports = async (req, res) => {
  setCors(req, res);
  if (handleOptions(req, res)) return;
  if (req.method !== 'GET') return json(res, 405, { detail: 'Method not allowed' });

  const auth = await requireUser(req, { admin: true });
  if (auth.error) return json(res, auth.status, { detail: auth.error });

  const db = await getDb();

  const [total_students, total_companies, total_applications, total_offers] = await Promise.all([
    db.collection('students').countDocuments({}),
    db.collection('companies').countDocuments({}),
    db.collection('applications').countDocuments({}),
    db.collection('applications').countDocuments({ status: 'offer' })
  ]);

  const avgCgpaDoc = await db.collection('students').aggregate([
    { $group: { _id: null, avg_cgpa: { $avg: '$cgpa' } } }
  ]).toArray();
  const avg_cgpa = avgCgpaDoc.length ? Number(avgCgpaDoc[0].avg_cgpa.toFixed(2)) : 0;

  const avgPkgDoc = await db.collection('companies').aggregate([
    { $group: { _id: null, avg_package: { $avg: '$package' } } }
  ]).toArray();
  const avg_package = avgPkgDoc.length ? Number(avgPkgDoc[0].avg_package.toFixed(2)) : 0;

  const placement_rate = total_students ? Number(((total_offers / total_students) * 100).toFixed(1)) : 0;

  const branch_stats = await db.collection('students').aggregate([
    { $group: { _id: '$branch', count: { $sum: 1 }, avg_cgpa: { $avg: '$cgpa' } } }
  ]).map((doc) => ({
    branch: doc._id,
    count: doc.count,
    avg_cgpa: Number((doc.avg_cgpa || 0).toFixed(2))
  })).toArray();

  const skill_demand = await db.collection('companies').aggregate([
    { $unwind: '$required_skills' },
    { $group: { _id: '$required_skills', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 10 }
  ]).map((doc) => ({ skill: doc._id, count: doc.count })).toArray();

  const sector_distribution = await db.collection('companies').aggregate([
    { $group: { _id: '$sector', count: { $sum: 1 } } }
  ]).map((doc) => ({ sector: doc._id, count: doc.count })).toArray();

  const recent_cursor = db.collection('applications').aggregate([
    { $sort: { applied_on: -1 } },
    { $limit: 10 },
    { $lookup: { from: 'students', localField: 'student_id', foreignField: '_id', as: 'student' } },
    { $lookup: { from: 'companies', localField: 'company_id', foreignField: '_id', as: 'company' } },
    { $unwind: '$student' },
    { $unwind: '$company' }
  ]);
  const recent_activity = [];
  for await (const doc of recent_cursor) {
    recent_activity.push({
      id: doc._id?.toString(),
      status: doc.status,
      applied_on: doc.applied_on,
      student_name: doc.student?.name,
      company_name: doc.company?.name,
      package: doc.company?.package
    });
  }

  return json(res, 200, {
    total_students,
    total_companies,
    total_applications,
    total_offers,
    placement_rate,
    avg_cgpa,
    avg_package,
    branch_stats,
    skill_demand,
    sector_distribution,
    recent_activity
  });
};
