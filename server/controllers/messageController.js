// server/controllers/messageController.js
// ─────────────────────────────────────────────────────────────
//  Handles: GET  /api/groups/:id/messages
//           POST /api/groups/:id/messages
//
//  DBMS concepts demonstrated:
//    • INNER JOIN (messages ↔ users) — One-to-Many relationship
//    • Composite index usage — idx_msg_group_time for fast fetch
//    • Offset-based pagination
//    • FK constraint: user must be a member before posting
// ─────────────────────────────────────────────────────────────

'use strict';

const { query } = require('../config/db');

// ── helper — verify membership ────────────────────────────────
async function isMember(userId, groupId) {
  const [row] = await query(
    'SELECT 1 FROM memberships WHERE user_id = ? AND group_id = ?',
    [userId, groupId]
  );
  return !!row;
}

// ── GET /api/groups/:id/messages ─────────────────────────────
exports.getMessages = async (req, res) => {
  try {
    const groupId = req.params.id;

    // Authorisation: must be a member to read messages
    if (!(await isMember(req.user.id, groupId)))
      return res.status(403).json({ error: 'Join the group to view messages.' });

    const limit  = Math.min(parseInt(req.query.limit, 10)  || 60, 100);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0,  0);

    // ── INNER JOIN — messages with sender info
    //    Uses composite index idx_msg_group_time for ORDER BY
    const messages = await query(`
      SELECT
        msg.id,
        msg.content,
        msg.created_at,
        u.id           AS user_id,
        u.username,
        u.avatar_color
      FROM messages msg
      INNER JOIN users u ON msg.user_id = u.id
      WHERE msg.group_id = ?
      ORDER BY msg.created_at ASC
      LIMIT ${limit} OFFSET ${offset}
    `, [groupId]);

    // Total count for pagination metadata
    const [{ total }] = await query(
      'SELECT COUNT(*) AS total FROM messages WHERE group_id = ?',
      [groupId]
    );

    return res.json({ messages, total, limit, offset });

  } catch (err) {
    console.error('[getMessages]', err.message);
    return res.status(500).json({ error: 'Failed to fetch messages.' });
  }
};

// ── POST /api/groups/:id/messages ────────────────────────────
exports.sendMessage = async (req, res) => {
  try {
    const groupId = req.params.id;
    const { content } = req.body;

    if (!content?.trim())
      return res.status(400).json({ error: 'Message content cannot be empty.' });

    if (content.trim().length > 2000)
      return res.status(400).json({ error: 'Message too long (max 2000 chars).' });

    // Authorisation: only members can post
    if (!(await isMember(req.user.id, groupId)))
      return res.status(403).json({ error: 'You must join the group to send messages.' });

    const result = await query(
      'INSERT INTO messages (content, user_id, group_id) VALUES (?, ?, ?)',
      [content.trim(), req.user.id, groupId]
    );

    // Return the full message object with JOIN data
    const [message] = await query(`
      SELECT
        msg.id, msg.content, msg.created_at,
        u.id AS user_id, u.username, u.avatar_color
      FROM messages msg
      INNER JOIN users u ON msg.user_id = u.id
      WHERE msg.id = ?
    `, [result.insertId]);

    return res.status(201).json({ message });

  } catch (err) {
    console.error('[sendMessage]', err.message);
    return res.status(500).json({ error: 'Failed to send message.' });
  }
};