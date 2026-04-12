// server/config/db.js
// ─────────────────────────────────────────────────────────────
//  MySQL Connection Pool
//  DBMS concept: Connection pooling reuses persistent connections
//  instead of opening a new TCP connection per query — essential
//  for handling concurrent requests efficiently.
// ─────────────────────────────────────────────────────────────

'use strict';

require('dotenv').config();
const mysql = require('mysql2/promise');

let dbConfig = {
  waitForConnections: true,
  connectionLimit  : 10,
  queueLimit       : 0,
  charset          : 'utf8mb4',
  timezone         : 'Z',
  // Enable SSL for cloud databases (Aiven, PlanetScale, etc.)
  ...(process.env.DB_SSL === 'true' && { ssl: { rejectUnauthorized: false } }),
};

// Railway native MySQL URL injection or standard variables
const connectionString = process.env.MYSQL_URL || process.env.DATABASE_URL;

if (connectionString) {
  dbConfig.uri = connectionString;
} else {
  dbConfig.host     = process.env.DB_HOST     || process.env.MYSQLHOST     || 'localhost';
  dbConfig.port     = process.env.DB_PORT     || process.env.MYSQLPORT     || 3306;
  dbConfig.user     = process.env.DB_USER     || process.env.MYSQLUSER     || 'root';
  dbConfig.password = process.env.DB_PASSWORD || process.env.MYSQLPASSWORD || '0424';
  dbConfig.database = process.env.DB_NAME     || process.env.MYSQLDATABASE || 'nexus_chat';
}

const pool = mysql.createPool(dbConfig);

/**
 * Execute a prepared statement using a pool connection.
 * Returns the rows array directly.
 *
 * @param {string}  sql    - Parameterised SQL
 * @param {Array}   params - Bound values
 * @returns {Promise<Array>}
 */
async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

/**
 * Acquire a dedicated connection for manual transaction control.
 * Caller MUST call conn.release() in a finally block.
 *
 * @returns {Promise<mysql2.Connection>}
 */
async function getConnection() {
  return pool.getConnection();
}

// Add this to db.js exports
async function execute(sql, params = []) {
  return pool.execute(sql, params); // Returns [rows, fields]
}

module.exports = { query, execute, getConnection, pool };