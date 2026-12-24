// Test harness (HMS-08). Builds a throwaway database "hms_test" from database/schema.sql and seed.sql,
// starts the API inside the test process on a free port, and gives each role its own logged-in client.
// Your real database (DB_NAME in .env) is never touched.
const fs = require('fs');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const REAL_DB = process.env.DB_NAME;
const TEST_DB = 'hms_test';
if (REAL_DB === TEST_DB) throw new Error('DB_NAME in .env is hms_test. Use another name for your real database.');
process.env.DB_NAME = TEST_DB;
process.env.ADMIN_PASSWORD = 'Admin1234';
process.env.NODE_ENV = 'test';
// Uploaded test files go to a temporary folder, never to your real uploads folder.
process.env.UPLOAD_DIR = path.join(require('os').tmpdir(), 'hms-test-uploads');

const mysql = require('mysql2/promise');
const { db: DB } = require('../src/config/env'); // same connection settings as the API (incl. local key retrieval)

async function buildDatabase() {
  const conn = await mysql.createConnection({
    host: DB.host, port: DB.port, user: DB.user, password: DB.password,
    allowPublicKeyRetrieval: DB.allowPublicKeyRetrieval, multipleStatements: true,
  });
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'database', f), 'utf8')
    .replace(/CREATE DATABASE IF NOT EXISTS hms\b/, `CREATE DATABASE IF NOT EXISTS ${TEST_DB}`)
    .replace(/^USE hms;/m, `USE ${TEST_DB};`);
  await conn.query(`DROP DATABASE IF EXISTS ${TEST_DB}`);
  await conn.query(read('schema.sql'));
  await conn.query(`USE ${TEST_DB}`);
  await conn.end();
}

async function seed() {
  const conn = await mysql.createConnection({
    host: DB.host, port: DB.port, user: DB.user, password: DB.password,
    allowPublicKeyRetrieval: DB.allowPublicKeyRetrieval, database: TEST_DB, multipleStatements: true,
  });
  await conn.query("SET time_zone = '+05:30'"); // same clock as the API, so CURDATE() agrees after midnight
  await conn.query(fs.readFileSync(path.join(__dirname, '..', '..', 'database', 'seed.sql'), 'utf8').replace(/^USE hms;/m, `USE ${TEST_DB};`));
  // Dr Perera (doctor 1) works every day, all day, so booking tests do not depend on the weekday or the clock.
  await conn.query(`DELETE FROM doctor_schedules WHERE doctor_id = 1;
    INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time, slot_minutes)
    SELECT 1, d, '00:00', '23:45', 15 FROM (SELECT 1 d UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 UNION SELECT 6 UNION SELECT 7) x;`);
  return conn;
}

let server;
let base;
async function startApi() {
  await buildDatabase();
  const app = require('../src/app');
  const bootstrap = require('../src/bootstrap');
  await bootstrap(); // creates "admin" with ADMIN_PASSWORD, as on a first install
  const db = await seed();
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
  return db;
}
async function stopApi(db) {
  if (db) await db.end();
  if (server) await new Promise((r) => server.close(r));
  await require('../src/config/db').pool.end();
  fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true });
}

// A client = one browser: its own cookie, its own address (the login limit is per address).
let ipCounter = 10;
function client(ip = `10.0.0.${ipCounter++}`) {
  let cookie = '';
  const call = async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    // Like a browser: when a response sets the cookie twice (refresh, then clear on logout), the last one wins.
    const all = res.headers.getSetCookie();
    const set = all.length ? all.at(-1) : null;
    if (set) cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0];
    const text = await res.text();
    let json = {};
    try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text }; }
    return { status: res.status, body: json, data: json.data, message: json.message, headers: res.headers, setCookie: set };
  };
  return {
    ip,
    get: (u) => call('GET', u), post: (u, b = {}) => call('POST', u, b), put: (u, b = {}) => call('PUT', u, b),
    patch: (u, b = {}) => call('PATCH', u, b), del: (u) => call('DELETE', u),
    login: (username, password = 'Test1234') => call('POST', '/auth/login', { username, password }),
    raw: (url, init) => fetch(base + url, init),
    // Multipart upload, as the browser sends a chosen file.
    upload: async (url, fields, file) => {
      const fd = new FormData();
      Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
      fd.append('file', new Blob([file.bytes], { type: file.type }), file.name);
      const res = await fetch(base + url, { method: 'POST', headers: { 'X-Forwarded-For': ip, Cookie: cookie }, body: fd });
      const json = await res.json().catch(() => ({}));
      return { status: res.status, data: json.data, message: json.message };
    },
    get cookie() { return cookie; },
  };
}

async function loggedIn(username, password) {
  const c = client();
  const r = await c.login(username, password);
  if (r.status !== 200) throw new Error(`Login failed for ${username}: ${r.status} ${r.message}`);
  return c;
}

const pad = (n) => String(n).padStart(2, '0');
function today(offsetDays = 0) {
  const d = new Date(Date.now() + 330 * 60000 + offsetDays * 86400000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

module.exports = { startApi, stopApi, client, loggedIn, today, TEST_DB };
