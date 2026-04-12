// server/middleware/authGuard.js
// Verifies Bearer JWT on every protected route.

'use strict';

const jwt = require('jsonwebtoken');
const { query } = require('../config/db');
const JWT_SECRET = process.env.JWT_SECRET || 'nexus_secret';

module.exports = async function authGuard(req, res, next) {
  const header = req.headers['authorization'] || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token)
    return res.status(401).json({ error: 'No token provided. Please log in.' });

  try {
    req.user = jwt.verify(token, JWT_SECRET);

    const [user] = await query(
      'SELECT id FROM users WHERE id = ? LIMIT 1',
      [req.user.id]
    );

    if (!user)
      return res.status(401).json({ error: 'Invalid session. Please log in again.' });

    next();
  } catch (err) {
    console.error('[authGuard]', err.message);
    return res.status(403).json({ error: 'Token invalid or expired.' });
  }
};