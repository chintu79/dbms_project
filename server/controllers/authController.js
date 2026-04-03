// server/controllers/authController.js
// ─────────────────────────────────────────────────────────────
//  Handles: POST /api/auth/register
//           POST /api/auth/login
//           GET  /api/auth/me
//
//  DBMS concepts demonstrated:
//    • UNIQUE constraint enforcement (username, email)
//    • NOT NULL — all required fields validated before insert
//    • Indexed lookup on username (idx_username)
// ─────────────────────────────────────────────────────────────

'use strict';

const db = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt    = require('jsonwebtoken');
const { query } = require('../config/db');

const AVATAR_COLORS = [
  '#6366f1','#ec4899','#14b8a6','#f59e0b',
  '#10b981','#3b82f6','#8b5cf6','#ef4444',
];

const JWT_SECRET  = process.env.JWT_SECRET  || 'nexus_secret';
const JWT_EXPIRES = process.env.JWT_EXPIRES || '7d';

// ── helpers ──────────────────────────────────────────────────
function signToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, email: user.email },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES }
  );
}

function randColor() {
  return AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
}

// ── POST /api/auth/register ───────────────────────────────────
exports.register = async (req, res) => {
    const { username, email, password } = req.body;
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        
        // Randomly pick a color for the user's avatar (matching your schema's hex requirement)
        const colors = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#8b5cf6'];
        const avatarColor = colors[Math.floor(Math.random() * colors.length)];

        const [result] = await db.execute(
            'INSERT INTO users (username, email, password_hash, avatar_color) VALUES (?, ?, ?, ?)',
            [username, email, hashedPassword, avatarColor]
        );

        const token = jwt.sign({ id: result.insertId, username }, process.env.JWT_SECRET);

        res.status(201).json({
            token,
            user: { id: result.insertId, username, email, avatar_color: avatarColor }
        });
    } catch (err) {
        console.error(err);
        res.status(400).json({ error: "Username or Email already exists." });
    }
};
// ── POST /api/auth/login ─────────────────────────────────────
exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password)
      return res.status(400).json({ error: 'Username and password are required.' });

    console.log('[login] Query params:', { username: username.trim() }); // Debug

    const users = await query(
      'SELECT * FROM users WHERE username = ? LIMIT 1',
      [username.trim()]
    );

    console.log('[login] Query result:', users); // Debug - see what you got back

    const user = users[0];

    if (!user)
      return res.status(401).json({ error: 'Invalid username or password.' });

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match)
      return res.status(401).json({ error: 'Invalid username or password.' });

    return res.json({
      message : 'Login successful.',
      token   : signToken(user),
      user    : {
        id           : user.id,
        username     : user.username,
        email        : user.email,
        avatar_color : user.avatar_color,
      },
    });

  } catch (err) {
    console.error('[login] Full error:', err); // Log EVERYTHING
    console.error('[login] Error message:', err.message);
    console.error('[login] Error code:', err.code);
    console.error('[login] Error sqlState:', err.sqlState);
    return res.status(500).json({ error: 'Server error.' });
  }
};
// ── GET /api/auth/me ─────────────────────────────────────────
exports.me = async (req, res) => {
  try {
    const [user] = await query(
      'SELECT id, username, email, avatar_color, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    if (!user) return res.status(404).json({ error: 'User not found.' });
    return res.json({ user });
  } catch (err) {
    console.error('[me]', err.message);
    return res.status(500).json({ error: 'Server error.' });
  }
};