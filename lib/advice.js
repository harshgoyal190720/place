const { GoogleGenerativeAI } = require('@google/generative-ai');

const TIMEOUT_MS = Number(process.env.TIMEOUT_MS || 10000);

const fallbackAdvice = {
  steps: [
    { icon: '🎯', action: 'Solve 3 DSA problems daily', reason: 'Strengthen problem-solving for tech rounds', priority: 'high', deadline: '14 days' },
    { icon: '📚', action: 'Ship a mini full-stack project', reason: 'Showcase practical skills for portfolios', priority: 'medium', deadline: '30 days' },
    { icon: '🚀', action: 'Apply to 2 companies every week', reason: 'Increase interview surface area', priority: 'medium', deadline: 'weekly' }
  ],
  readiness_score: 62,
  summary: 'Good momentum; focus on depth and consistent applications.'
};

function buildPrompt(student, applications = [], recommendations = []) {
  const top = recommendations[0] || {};
  return `
Analyze this student's placement readiness and give exactly 3 next steps.

Student Profile:
- Name: ${student.name}, Branch: ${student.branch}, CGPA: ${student.cgpa}
- Skills: ${(student.skills || []).join(', ')}
- Projects: ${student.projects}, Internships: ${student.internships}, Backlogs: ${student.backlogs}
- Applications sent: ${applications.length}, Offers: ${student.offers || 0}
- Top matched company: ${top.name || ''} (${top.selection_probability || 0}% match)

Respond ONLY with this JSON structure, no markdown, no extra text:
{
  "steps": [
    { "icon": "🎯", "action": "...", "reason": "...", "priority": "high|medium|low", "deadline": "..." },
    { "icon": "📚", "action": "...", "reason": "...", "priority": "high|medium|low", "deadline": "..." },
    { "icon": "🚀", "action": "...", "reason": "...", "priority": "high|medium|low", "deadline": "..." }
  ],
  "readiness_score": <number 0-100>,
  "summary": "<one sentence placement outlook>"
}`;
}

async function getAdvice(student, applications, recommendations) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fallbackAdvice;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-pro-latest' });
    const prompt = buildPrompt(student, applications, recommendations);
    const result = await model.generateContent(
      { contents: [{ parts: [{ text: prompt }] }] },
      { signal: controller.signal }
    );
    clearTimeout(timer);
    const text = result.response?.text() || '';
    const normalized = text.replace(/'/g, '"');
    const parsed = JSON.parse(normalized);
    return parsed;
  } catch (err) {
    clearTimeout(timer);
    return fallbackAdvice;
  }
}

module.exports = { getAdvice, fallbackAdvice };
