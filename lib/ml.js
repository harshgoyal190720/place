function computeSkillMatchScore(studentSkills = [], companySkills = []) {
  const vocab = Array.from(new Set([...studentSkills, ...companySkills].map((s) => String(s).toLowerCase())));
  if (!vocab.length) return 0;
  const studentSet = new Set(studentSkills.map((s) => String(s).toLowerCase()));
  const companySet = new Set(companySkills.map((s) => String(s).toLowerCase()));

  let dot = 0;
  let studentMag = 0;
  let companyMag = 0;
  for (const skill of vocab) {
    const s = studentSet.has(skill) ? 1 : 0;
    const c = companySet.has(skill) ? 1 : 0;
    dot += s * c;
    studentMag += s;
    companyMag += c;
  }
  const denom = Math.sqrt(studentMag || 1) * Math.sqrt(companyMag || 1);
  const sim = denom ? dot / denom : 0;
  return Number(sim.toFixed(4));
}

function computeSelectionProbability(student = {}, company = {}) {
  const skillMatch = computeSkillMatchScore(student.skills || [], company.required_skills || []);
  const cgpaRatio = Math.min((student.cgpa || 0) / Math.max(company.required_cgpa || 1, 1), 1.2);
  const projectsScore = Math.min((student.projects || 0) / 3, 1.0);
  const internshipScore = Math.min((student.internships || 0) / 2, 1.0);
  const backlogPenalty = student.backlogs ? 0.6 : 1.0;

  const prob = (
    0.35 * skillMatch +
    0.25 * cgpaRatio +
    0.15 * projectsScore +
    0.15 * internshipScore +
    0.10 * backlogPenalty
  );
  return Number((prob * 100).toFixed(1));
}

function computeRecommendations(student = {}, companies = []) {
  const results = [];
  for (const company of companies) {
    if ((student.cgpa || 0) < (company.required_cgpa || 0) - 0.5) continue;
    const selectionProbability = computeSelectionProbability(student, company);
    const missingSkills = Array.from(
      new Set(company.required_skills || [])
    ).filter((s) => !(student.skills || []).includes(s)).slice(0, 4);
    const matchLabel = selectionProbability > 75 ? 'Excellent' : selectionProbability > 50 ? 'Good' : 'Fair';
    results.push({
      ...company,
      skill_match_score: computeSkillMatchScore(student.skills || [], company.required_skills || []),
      selection_probability: selectionProbability,
      missing_skills: missingSkills,
      match_label: matchLabel
    });
  }
  return results.sort((a, b) => (b.selection_probability || 0) - (a.selection_probability || 0)).slice(0, 8);
}

function getSkillGapAnalysis(student = {}, targetCompanies = []) {
  const counts = {};
  for (const comp of targetCompanies) {
    for (const skill of comp.required_skills || []) {
      const key = String(skill).toLowerCase();
      counts[key] = (counts[key] || 0) + 1;
    }
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  const studentSkills = new Set((student.skills || []).map((s) => String(s).toLowerCase()));

  const critical = [];
  const recommended = [];
  const optional = [];

  for (const [skill, freq] of Object.entries(counts)) {
    if (studentSkills.has(skill)) continue;
    const pct = (freq / total) * 100;
    if (pct > 60) critical.push(skill);
    else if (pct >= 30) recommended.push(skill);
    else optional.push(skill);
  }
  return { critical, recommended, optional };
}

module.exports = {
  computeSkillMatchScore,
  computeSelectionProbability,
  computeRecommendations,
  getSkillGapAnalysis
};
