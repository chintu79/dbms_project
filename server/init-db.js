'use strict';

require('dotenv').config();
const fs = require('fs/promises');
const path = require('path');
const mysql = require('mysql2/promise');

const {
  DB_HOST = 'localhost',
  DB_PORT = '3306',
  DB_USER = 'root',
  DB_PASSWORD = '',
} = process.env;

const schemaPath = path.join(__dirname, 'schema.sql');

async function main() {
  const sql = await fs.readFile(schemaPath, 'utf8');
  const connection = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    multipleStatements: true,
    charset: 'utf8mb4',
  });

  try {
    console.log(`Loading Nexus Chat schema into database...`);
    await connection.query(sql);
    console.log('✅ Database schema initialized successfully.');
  } finally {
    await connection.end();
  }
}

main().catch((err) => {
  console.error('Database initialization failed:', err.message);
  process.exit(1);
});
