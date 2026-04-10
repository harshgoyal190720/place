const bcrypt = require('bcryptjs');
const { getDb } = require('../../lib/db');
const { signToken } = require('../../lib/jwt');
const { json, setCors, handleOptions } = require('../../lib/http');

module.exports = async (req, res) => {
  setCors(req, res);
  if (handleOptions(req, res)) return;
  if (req.method !== 'POST') {
    return json(res, 405, { detail: 'Method not allowed' });
  }

  try {
    const body = await new Promise((resolve, reject) => {
      let data = '';
      req.on('data', (chunk) => { data += chunk; });
      req.on('end', () => resolve(data));
      req.on('error', reject);
    });
    const payload = JSON.parse(body || '{}');
    const { email, password } = payload;
    if (!email || !password) {
      return json(res, 400, { detail: 'Email and password are required' });
    }
    const db = await getDb();
    const user = await db.collection('users').findOne({ email });
    const hashed = user?.password?.buffer || user?.password;
    if (!user || !hashed || !bcrypt.compareSync(password, hashed)) {
      return json(res, 401, { detail: 'Invalid credentials' });
    }
    const token = signToken(user._id.toString(), user.role);
    return json(res, 200, {
      token,
      role: user.role,
      name: user.name,
      student_id: user.student_id ? user.student_id.toString() : null
    });
  } catch (err) {
    return json(res, 500, { detail: 'Login failed', error: err.message });
  }
};
