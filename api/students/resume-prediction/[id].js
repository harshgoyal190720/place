const { ObjectId } = require('mongodb');
const { getDb } = require('../../../lib/db');
const { requireUser } = require('../../../lib/jwt');
const { json, setCors, handleOptions } = require('../../../lib/http');
const { toPlain } = require('../../../lib/serialize');
const ml = require('../../../lib/ml');

function extractSkillsFromText(text, companies) {
  const vocabulary = new Set();
  companies.forEach((c) => (c.required_skills || []).forEach((s) => vocabulary.add(String(s).toLowerCase())));
  const lower = (text || '').toLowerCase();
  const found = [];
  for (const skill of vocabulary) {
    if (lower.includes(skill)) found.push(skill);
  }
  return found;
}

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
  if (!student.resume_text) return json(res, 400, { detail: 'Resume not uploaded' });

  const companies = await db.collection('companies').find({}).toArray();
  const resumeSkills = extractSkillsFromText(student.resume_text, companies);
  const enrichedStudent = {
    ...student,
    skills: Array.from(new Set([...(student.skills || []), ...resumeSkills]))
  };

  const predictions = companies.map((comp) => {
    const probability = ml.computeSelectionProbability(enrichedStudent, comp);
    const compSkills = (comp.required_skills || []).map((s) => String(s).toLowerCase());
    return {
      company: comp.name,
      selection_probability: probability,
      matched_from_resume: resumeSkills.filter((s) => compSkills.includes(s)),
      missing_skills: compSkills.filter((s) => !enrichedStudent.skills.map((x) => x.toLowerCase()).includes(s))
    };
  }).sort((a, b) => b.selection_probability - a.selection_probability).slice(0, 10);

  return json(res, 200, { resume_skills: resumeSkills, predictions });
};
