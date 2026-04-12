// server/server.js
// ─────────────────────────────────────────────────────────────
//  Nexus Chat — Express Entry Point
// ─────────────────────────────────────────────────────────────

'use strict';

require('dotenv').config();

const path         = require('path');
const express      = require('express');
const cors         = require('cors');
const authRoutes   = require('./routes/authRoutes');
const groupRoutes  = require('./routes/groupRoutes');
const msgRoutes    = require('./routes/messageRoutes');

const app  = express();
const PORT = process.env.PORT || 5000;

// ── CORS ──────────────────────────────────────────────────────
const allowedOrigins = [
  process.env.FRONTEND_URL || 'http://localhost:5500',
  'http://127.0.0.1:5500', 'https://dbmsproject-production-23d9.up.railway.app/api',
];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true); // server-to-server or same-origin requests
    if (allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error(`CORS policy: origin ${origin} not allowed`));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// ── Body parsing ──────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Routes ────────────────────────────────────────────────────
app.use('/api/auth',   authRoutes);
app.use('/api/groups', groupRoutes);

// Message routes are nested under groups — mergeParams carries :id
app.use('/api/groups/:id/messages', msgRoutes);

// ── Health check ──────────────────────────────────────────────
app.get('/api/health', (_req, res) =>
  res.json({ status: 'ok', time: new Date().toISOString() })
);

// ── Serve frontend (client/) ──────────────────────────────────
app.use(express.static(path.join(__dirname, '..', 'client')));

// For any non-API route, serve index.html (SPA fallback)
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'client', 'index.html'));
});

// ── Global error handler ──────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('[unhandled]', err);
  res.status(500).json({ error: 'Internal server error.' });
});

// ── Start ─────────────────────────────────────────────────────
app.listen(PORT, () =>
  console.log(`🚀  Nexus Chat server → http://localhost:${PORT}`)
);