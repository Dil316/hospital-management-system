// Shared by backup.js and restore.js: where backups are kept, the MySQL tools, dumping, loading and checking.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { spawn } = require('child_process');
const { pipeline } = require('stream/promises');

process.chdir(path.join(__dirname, '..')); // so server/.env is found, wherever the script is started from
const mysql = require('mysql2/promise');
const { db, uploadDir } = require('../src/config/env');

// BACKUP_DIR in server/.env, otherwise HMS-Backups at the top of this drive.
const backupDir = path.resolve(process.env.BACKUP_DIR || path.join(path.parse(__dirname).root, 'HMS-Backups'));
const NAME = /^hms-\d{4}-\d{2}-\d{2}_\d{6}$/; // only folders with this name are ever listed or removed

function findTool(name) {
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  const dirs = [process.env.MYSQL_BIN, ...(process.env.PATH || '').split(path.delimiter)];
  const base = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'MySQL');
  if (process.platform === 'win32' && fs.existsSync(base)) {
    dirs.push(...fs.readdirSync(base).filter((d) => d.startsWith('MySQL Server')).sort().reverse().map((d) => path.join(base, d, 'bin')));
  }
  const found = dirs.filter(Boolean).map((d) => path.join(d, exe)).find((f) => fs.existsSync(f));
  if (!found) throw new Error(`${exe} was not found. Set MYSQL_BIN in server/.env to the "bin" folder of MySQL Server.`);
  return found;
}

const connection = () => ['--protocol=TCP', `--host=${db.host}`, `--port=${db.port}`, `--user=${db.user}`, '--default-character-set=utf8mb4'];
// The password goes through the environment, so it never appears in the list of running programs.
const toolEnv = () => ({ ...process.env, MYSQL_PWD: db.password });

function finished(child, name) {
  let errors = '';
  child.stderr.on('data', (d) => { errors += d; });
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${name} failed: ${errors.trim() || `code ${code}`}`))));
  });
}

async function dump(file) {
  const child = spawn(findTool('mysqldump'),
    [...connection(), '--single-transaction', '--no-tablespaces', '--set-gtid-purged=OFF', '--routines', '--triggers', '--hex-blob', db.database],
    { env: toolEnv(), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  await Promise.all([finished(child, 'mysqldump'), pipeline(child.stdout, zlib.createGzip(), fs.createWriteStream(file))]);
}

async function load(file, database) {
  const child = spawn(findTool('mysql'), [...connection(), database], { env: toolEnv(), windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
  const done = finished(child, 'mysql');
  const sent = pipeline(fs.createReadStream(file), zlib.createGunzip(), child.stdin);
  const [a, b] = await Promise.allSettled([done, sent]);
  if (a.status === 'rejected') throw a.reason;
  if (b.status === 'rejected') throw b.reason;
}

const connect = () => mysql.createConnection({
  host: db.host, port: db.port, user: db.user, password: db.password, allowPublicKeyRetrieval: db.allowPublicKeyRetrieval,
});

async function countRows(database) {
  const conn = await connect();
  try {
    const [tables] = await conn.query(
      "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = ? AND table_type = 'BASE TABLE' ORDER BY table_name", [database]);
    const counts = {};
    for (const { name } of tables) {
      const [[row]] = await conn.query('SELECT COUNT(*) AS n FROM ??.??', [database, name]);
      counts[name] = Number(row.n);
    }
    return counts;
  } finally { await conn.end(); }
}

async function recreate(database) {
  const conn = await connect();
  try {
    await conn.query('DROP DATABASE IF EXISTS ??', [database]);
    await conn.query('CREATE DATABASE ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [database]);
  } finally { await conn.end(); }
}

async function drop(database) {
  const conn = await connect();
  try { await conn.query('DROP DATABASE IF EXISTS ??', [database]); } finally { await conn.end(); }
}

async function sha256(file) {
  const hash = crypto.createHash('sha256');
  await pipeline(fs.createReadStream(file), hash);
  return hash.digest('hex');
}

function countFiles(dir) {
  if (!fs.existsSync(dir)) return 0;
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).length;
}

const listBackups = (kind) => {
  const dir = path.join(backupDir, kind);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((n) => NAME.test(n)).sort().reverse().map((n) => path.join(dir, n));
};

function stamp(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}_${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
}

// Makes one complete backup folder: database, patient documents and a manifest used to check it later.
// It is written as ".partial" and renamed at the end, so an interrupted backup is never mistaken for a good one.
async function makeBackup(kind) {
  const final = path.join(backupDir, kind, `hms-${stamp()}`);
  const work = `${final}.partial`;
  fs.mkdirSync(work, { recursive: true });
  try {
    const sql = path.join(work, 'hms.sql.gz');
    const before = await countRows(db.database);
    if (!Object.keys(before).length) throw new Error(`The ${db.database} database has no tables.`);
    await dump(sql);
    const after = await countRows(db.database); // people may be working during the backup, so a range is kept
    if (fs.existsSync(uploadDir)) fs.cpSync(uploadDir, path.join(work, 'uploads'), { recursive: true });
    const rows = {};
    for (const t of Object.keys(before)) rows[t] = [Math.min(before[t], after[t]), Math.max(before[t], after[t])];
    fs.writeFileSync(path.join(work, 'manifest.json'), JSON.stringify({
      createdAt: new Date().toISOString(), database: db.database, sha256: await sha256(sql), rows,
      documents: countFiles(path.join(work, 'uploads')),
    }, null, 2));
    fs.renameSync(work, final);
    return final;
  } catch (err) {
    fs.rmSync(work, { recursive: true, force: true });
    throw err;
  }
}

// Loads a backup into another database and compares it with its manifest. Throws if anything differs.
async function checkBackup(dir, database) {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const sql = path.join(dir, 'hms.sql.gz');
  if (await sha256(sql) !== manifest.sha256) throw new Error('The backup file is damaged (its checksum does not match).');
  if (countFiles(path.join(dir, 'uploads')) !== manifest.documents) throw new Error('Some patient documents are missing from the backup.');
  await recreate(database);
  await load(sql, database);
  await compare(manifest, database);
  return manifest;
}

async function compare(manifest, database) {
  const counts = await countRows(database);
  for (const [table, [low, high]] of Object.entries(manifest.rows)) {
    if (!(counts[table] >= low && counts[table] <= high)) {
      throw new Error(`Table ${table} has ${counts[table] ?? 'no'} rows after the restore; the backup recorded ${low}.`);
    }
  }
}

module.exports = {
  db, uploadDir, backupDir, listBackups, makeBackup, checkBackup, compare, load, recreate, drop, stamp, countFiles,
};
