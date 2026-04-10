const jwt = require('jsonwebtoken');
const { ObjectId } = require('mongodb');
const { getDb } = require('./db');

const JWT_SECRET = process.env.JWT_SECRET || 'placeiq-jwt-secret-2024';

function signToken(userId, role) {
  return jwt.sign(
    { sub: userId, role },
    JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '7d' }
  );
}

async function requireUser(req, { admin = false } = {}) {
  const header = req.headers.authorization || req.headers.Authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return { error: 'Authorization required', status: 401 };
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    const db = await getDb();
    const user = await db.collection('users').findOne({ _id: new ObjectId(payload.sub) });
    if (!user) {
      return { error: 'User not found', status: 401 };
    }
    if (admin && user.role !== 'admin') {
      return { error: 'Admin access required', status: 403 };
    }
    user._id = user._id.toString();
    return { user };
  } catch (err) {
    return { error: 'Invalid token', status: 401 };
  }
}

module.exports = { signToken, requireUser };
