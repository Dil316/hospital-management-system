// First-time setup on a new computer. Run setup.bat in the project folder (it installs the packages, then runs this).
//   1. creates the "hms" database from database/schema.sql (an existing one is kept as it is)
//   2. creates a MySQL user "hms" that can use only the hms and hms_test databases
//   3. creates the first administrator, and loads the sample data if you want it
//   4. writes server/.env (last, so a failed run can simply be started again)
// The MySQL root password is used once and never saved. The admin password is stored only as a bcrypt hash.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const mysql = require('mysql2/promise');

const root = path.join(__dirname, '..', '..');
const envFile = path.join(root, 'server', '.env');
const readSql = (f) => fs.readFileSync(path.join(root, 'database', f), 'utf8');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
let muted = false;
rl._writeToOutput = (s) => { if (!muted) rl.output.write(s); else if (s.includes('\n')) rl.output.write('\n'); };
const lines = [];
const waiting = [];
let ended = false;
rl.on('line', (l) => (waiting.length ? waiting.shift()(l) : lines.push(l)));
rl.on('close', () => { ended = true; while (waiting.length) waiting.shift()(null); });
async function ask(question, hidden = false) {
  muted = false;
  process.stdout.write(question);
  muted = hidden;
  let answer;
  if (lines.length) answer = lines.shift();
  else if (ended) answer = null;
  else answer = await new Promise((resolve) => waiting.push(resolve));
  muted = false;
  if (answer === null) throw new Error('Setup was stopped.');
  return answer;
}

async function connectAsRoot() {
  for (let attempt = 1; ; attempt += 1) {
    const password = await ask('MySQL root password: ', true);
    try {
      return await mysql.createConnection({
        host: 'localhost', port: 3306, user: 'root', password, allowPublicKeyRetrieval: true, multipleStatements: true,
      });
    } catch (err) {
      if (err.code === 'ECONNREFUSED') {
        throw new Error('MySQL is not running on port 3306. Install MySQL 8, or start its service (Windows Services > MySQL80 > Start), then run setup.bat again.');
      }
      if (err.code !== 'ER_ACCESS_DENIED_ERROR' || attempt >= 3) throw err;
      console.log('That password was not accepted. Try again.');
    }
  }
}

async function askAdminPassword() {
  const { password: rule } = require('../src/validators/userValidators');
  for (;;) {
    const first = await ask('New password for the HMS "admin" login (8+ characters, letters and numbers): ', true);
    const check = rule.safeParse(first);
    if (!check.success) { console.log(check.error.issues[0].message); continue; }
    if (first === await ask('Type it again: ', true)) return first;
    console.log('The two passwords do not match. Try again.');
  }
}

(async () => {
  let conn;
  let pool;
  try {
    if (fs.existsSync(envFile)) {
      console.log('server/.env already exists, so this computer is already set up. Nothing was changed.');
      console.log('To set up again, rename server/.env first.');
      return;
    }
    console.log('Nothing appears on screen while you type a password. Type it and press Enter.\n');
    conn = await connectAsRoot();

    // 1. Database
    const [tables] = await conn.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'hms'");
    if (tables.length === 0) {
      await conn.query(readSql('schema.sql'));
      console.log('Created the hms database.');
    } else {
      const [roles] = await conn.query('SELECT COUNT(*) AS n FROM hms.roles').catch(() => [[{ n: 0 }]]);
      if (!roles[0].n) throw new Error('The hms database exists but is incomplete. Check it in MySQL Workbench; if nothing in it is needed, drop it and run setup.bat again.');
      console.log('The hms database already exists. Its data was kept.');
    }

    // 2. MySQL user for the application
    const dbPassword = `${crypto.randomBytes(18).toString('hex')}-Hm5`;
    await conn.query("CREATE USER IF NOT EXISTS 'hms'@'localhost' IDENTIFIED BY ?", [dbPassword]);
    await conn.query("ALTER USER 'hms'@'localhost' IDENTIFIED BY ?", [dbPassword]);
    await conn.query("GRANT ALL PRIVILEGES ON hms.* TO 'hms'@'localhost'");
    await conn.query("GRANT ALL PRIVILEGES ON hms_test.* TO 'hms'@'localhost'"); // for npm test
    console.log('Created the MySQL user "hms".');

    // 3. First administrator, through the same code the server uses on first start
    const settings = {
      PORT: '5000', NODE_ENV: 'development',
      DB_HOST: 'localhost', DB_PORT: '3306', DB_USER: 'hms', DB_PASSWORD: dbPassword, DB_NAME: 'hms',
      JWT_SECRET: crypto.randomBytes(48).toString('hex'),
      SESSION_MINUTES: '15', COOKIE_SECURE: 'false', CLIENT_ORIGIN: 'http://localhost:5173', UPLOAD_DIR: 'uploads',
    };
    Object.assign(process.env, settings);
    const [[admins]] = await conn.query("SELECT COUNT(*) AS n FROM hms.users u JOIN hms.roles r ON r.role_id = u.role_id WHERE r.role_name = 'Admin'");
    if (admins.n === 0) {
      process.env.ADMIN_PASSWORD = await askAdminPassword();
      ({ pool } = require('../src/config/db'));
      await require('../src/bootstrap')();
    } else {
      console.log('An administrator already exists. Its password was not changed.');
    }

    // 4. Settings file
    fs.writeFileSync(envFile, `# Written by setup on this computer. Never commit this file to Git.\n${
      Object.entries(settings).map(([k, v]) => `${k}=${v}`).join('\n')}\n`, { mode: 0o600 });
    console.log('Wrote server/.env.');

    // Sample data, only into a database that has no patients or departments yet
    const [[used]] = await conn.query('SELECT (SELECT COUNT(*) FROM hms.patients) + (SELECT COUNT(*) FROM hms.departments) AS n');
    if (used.n === 0 && /^y/i.test((await ask('Load the sample data for testing? (y/n): ')).trim())) {
      await conn.query("SET time_zone = '+05:30'");
      await conn.query(readSql('seed.sql'));
      console.log('Loaded the sample data. Every sample login uses the password Test1234.');
    }
    console.log('\nSetup is complete.');
  } catch (err) {
    console.error(`\nSetup did not finish: ${err.message}`);
    process.exitCode = 1;
  } finally {
    rl.close();
    if (conn) await conn.end();
    if (pool) await pool.end();
  }
})();
