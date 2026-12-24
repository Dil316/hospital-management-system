// MySQL connection pool (NFR-03) and helpers for queries and transactions.
const mysql = require('mysql2/promise');
const { db } = require('./env');

const pool = mysql.createPool({
  ...db,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,      // return DATE/DATETIME as plain strings
  decimalNumbers: true,   // return DECIMAL as numbers
  timezone: '+05:30',
});

// Store and read times in Sri Lanka time (HMS-06 section 2), whatever the server's own zone.
pool.on('connection', (conn) => conn.query("SET time_zone = '+05:30'"));

// Run one parameterised query (NFR-08: never build SQL from strings).
async function query(sql, params = [], conn = pool) {
  const [rows] = await conn.execute(sql, params);
  return rows;
}

// Run several queries that must all succeed or all fail (HMS-05 section 8.2).
// If MySQL stops the transaction because two users locked the same rows at the same moment (deadlock),
// everything is rolled back and the work is tried again, up to 3 times.
const RETRY_CODES = ['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'];

async function withTransaction(work, attempts = 3) {
  for (let attempt = 1; ; attempt += 1) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await work(conn);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      if (!RETRY_CODES.includes(err.code) || attempt >= attempts) throw err;
      await new Promise((r) => setTimeout(r, 20 * attempt + Math.random() * 30));
    } finally {
      conn.release();
    }
  }
}

module.exports = { pool, query, withTransaction };
