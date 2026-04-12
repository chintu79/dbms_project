// server/controllers/groupController.js
// ─────────────────────────────────────────────────────────────
//  Handles group CRUD + join/leave operations.
//
//  DBMS concepts demonstrated:
//    • JOIN queries  — LEFT JOIN groups + users + memberships
//    • GROUP BY aggregation — count members, messages per group
//    • Transactions  — atomic group-create + auto-join creator
//    • Row-level locking (FOR UPDATE) — prevent race on join
//    • FK constraint enforcement — memberships reference groups
// ─────────────────────────────────────────────────────────────

'use strict';

const { query, getConnection } = require('../config/db');

// ── GET /api/groups — all groups (uses v_group_stats VIEW) ───
exports.getAll = async (req, res) => {
  try {
    // The VIEW already does the heavy JOIN + aggregation
    const groups = await query(`
      SELECT
        gs.*,
        CASE WHEN m.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_member
      FROM v_group_stats gs
      LEFT JOIN memberships m
        ON gs.id = m.group_id AND m.user_id = ?
      ORDER BY gs.created_at DESC
    `, [req.user.id]);

    return res.json({ groups });
  } catch (err) {
    console.error('[getAll groups]', err.message);
    return res.status(500).json({ error: 'Failed to fetch groups.' });
  }
};

// ── GET /api/groups/mine ─────────────────────────────────────
exports.getMine = async (req, res) => {
  try {
    // JOIN query — One-to-Many + Many-to-Many
    const groups = await query(`
      SELECT
        g.id, g.name, g.description, g.max_members, g.created_at,
        m.role, m.joined_at,
        u.username AS creator_name,
        COUNT(m2.user_id) AS member_count
      FROM memberships m
      JOIN \`groups\` g   ON m.group_id = g.id
      JOIN users      u   ON g.created_by = u.id
      LEFT JOIN memberships m2 ON g.id = m2.group_id
      WHERE m.user_id = ?
      GROUP BY g.id, g.name, g.description, g.max_members,
               g.created_at, m.role, m.joined_at, u.username
      ORDER BY m.joined_at DESC
    `, [req.user.id]);

    return res.json({ groups });
  } catch (err) {
    console.error('[getMine]', err.message);
    return res.status(500).json({ error: 'Failed to fetch your groups.' });
  }
};

// ── GET /api/groups/:id ──────────────────────────────────────
exports.getOne = async (req, res) => {
  try {
    const { id } = req.params;

    const [group] = await query(`
      SELECT
        g.id, g.name, g.description, g.max_members, g.created_at,
        u.username AS creator_name, u.avatar_color AS creator_color,
        COUNT(DISTINCT m.user_id) AS member_count
      FROM \`groups\` g
      LEFT JOIN users u       ON g.created_by = u.id
      LEFT JOIN memberships m ON g.id = m.group_id
      WHERE g.id = ?
      GROUP BY g.id, g.name, g.description, g.max_members,
               g.created_at, u.username, u.avatar_color
    `, [id]);

    if (!group) return res.status(404).json({ error: 'Group not found.' });

    // Fetch member list (JOIN)
    const members = await query(`
      SELECT u.id, u.username, u.avatar_color, m.role, m.joined_at
      FROM memberships m
      JOIN users u ON m.user_id = u.id
      WHERE m.group_id = ?
      ORDER BY m.role DESC, m.joined_at ASC
    `, [id]);

    const [membership] = await query(
      'SELECT role FROM memberships WHERE user_id = ? AND group_id = ?',
      [req.user.id, id]
    );

    return res.json({
      group,
      members,
      is_member : !!membership,
      user_role : membership?.role || null,
    });
  } catch (err) {
    console.error('[getOne group]', err.message);
    return res.status(500).json({ error: 'Failed to fetch group.' });
  }
};

// ── POST /api/groups — create group ─────────────────────────
exports.create = async (req, res) => {
  const { name, description, max_members } = req.body;

  if (!name?.trim())
    return res.status(400).json({ error: 'Group name is required.' });

  const maxM = parseInt(max_members) || 50;
  if (maxM < 2 || maxM > 500)
    return res.status(400).json({ error: 'max_members must be 2–500.' });

  const conn = await getConnection();
  try {
    // ── TRANSACTION: insert group + auto-join creator as admin ──
    await conn.beginTransaction();

    const [gRes] = await conn.execute(
      `INSERT INTO \`groups\` (name, description, max_members, created_by)
       VALUES (?, ?, ?, ?)`,
      [name.trim(), description?.trim() || null, maxM, req.user.id]
    );
    const groupId = gRes.insertId;

    // Creator is automatically admin — single atomic operation
    await conn.execute(
      `INSERT INTO memberships (user_id, group_id, role) VALUES (?, ?, 'admin')`,
      [req.user.id, groupId]
    );

    await conn.commit();

    const [group] = await query(
      'SELECT * FROM v_group_stats WHERE id = ?', [groupId]
    );

    return res.status(201).json({ message: 'Group created!', group });

  } catch (err) {
    await conn.rollback();
    console.error('[create group]', err.message);
    return res.status(500).json({ error: 'Failed to create group.' });
  } finally {
    conn.release();
  }
};

// ── POST /api/groups/:id/join ────────────────────────────────
//  CORE DBMS FEATURE: enforces max_members with a transaction
//  + row-level lock (FOR UPDATE) to prevent race conditions.
exports.join = async (req, res) => {
  const conn = await getConnection();
  try {
    const { id: groupId } = req.params;
    const userId = req.user.id;

    await conn.beginTransaction();

    // Lock the group row — concurrent joins cannot proceed past this
    const [[group]] = await conn.execute(
      'SELECT max_members FROM `groups` WHERE id = ? FOR UPDATE',
      [groupId]
    );

    if (!group) {
      await conn.rollback();
      return res.status(404).json({ error: 'Group not found.' });
    }

    // Check already member
    const [[dup]] = await conn.execute(
      'SELECT 1 FROM memberships WHERE user_id = ? AND group_id = ?',
      [userId, groupId]
    );
    if (dup) {
      await conn.rollback();
      return res.status(400).json({ error: 'You are already in this group.' });
    }

    // Count current members (inside the lock — safe count)
    const [[{ cnt }]] = await conn.execute(
      'SELECT COUNT(*) AS cnt FROM memberships WHERE group_id = ?',
      [groupId]
    );

    if (cnt >= group.max_members) {
      await conn.rollback();
      return res.status(400).json({
        error: `Group is full (${group.max_members}/${group.max_members} members).`,
      });
    }

    await conn.execute(
      `INSERT INTO memberships (user_id, group_id, role) VALUES (?, ?, 'member')`,
      [userId, groupId]
    );

    await conn.commit();
    return res.json({ message: 'Joined group successfully!' });

  } catch (err) {
    await conn.rollback();
    console.error('[join group]', err.message);
    return res.status(500).json({ error: 'Failed to join group.' });
  } finally {
    conn.release();
  }
};

// ── POST /api/groups/:id/leave ───────────────────────────────
exports.leave = async (req, res) => {
  try {
    const result = await query(
      'DELETE FROM memberships WHERE user_id = ? AND group_id = ?',
      [req.user.id, req.params.id]
    );
    if (!result.affectedRows)
      return res.status(400).json({ error: 'You are not a member of this group.' });

    return res.json({ message: 'Left group successfully.' });
  } catch (err) {
    console.error('[leave group]', err.message);
    return res.status(500).json({ error: 'Failed to leave group.' });
  }
};

exports.createGroup = async (req, res) => {
  try {
    console.log('[createGroup] Request body:', req.body); // Log input
    console.log('[createGroup] User ID:', req.user?.id); // Log auth
    
    // ... your group creation code ...

  } catch (err) {
    console.error('[createGroup] Full error:', err);
    console.error('[createGroup] Message:', err.message);
    console.error('[createGroup] Stack:', err.stack);
    return res.status(500).json({ error: 'Server error.' });
  }
};