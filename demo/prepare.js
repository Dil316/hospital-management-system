// Fills the demo database from schema.sql and seed.sql. Every login, admin included, gets DEMO_PASSWORD.
const fs = require('fs');
const path = require('path');

process.env.ADMIN_PASSWORD = process.env.DEMO_PASSWORD;
const server = path.join(__dirname, '..', 'server');
const mysql = require(path.join(server, 'node_modules', 'mysql2', 'promise'));
const sql = (f) => fs.readFileSync(path.join(__dirname, '..', 'database', f), 'utf8');

async function connect() {
  for (let i = 0; ; i += 1) {
    try {
      return await mysql.createConnection({ socketPath: '/data/mysql.sock', user: 'root', multipleStatements: true });
    } catch (err) {
      if (i >= 120) throw err;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

(async () => {
  const conn = await connect();
  await conn.query("DROP DATABASE IF EXISTS hms; DROP USER IF EXISTS 'hms'@'localhost'");
  await conn.query(sql('schema.sql'));
  await conn.query("CREATE USER 'hms'@'localhost' IDENTIFIED BY ?", [process.env.DB_PASSWORD]);
  await conn.query("GRANT ALL PRIVILEGES ON hms.* TO 'hms'@'localhost'");
  await require(path.join(server, 'src', 'bootstrap'))(); // the administrator; also checks the password rule
  await conn.query("SET time_zone = '+05:30'");
  await conn.query(sql('seed.sql'));
  await conn.query("UPDATE hms.users u JOIN (SELECT password_hash h FROM hms.users WHERE username = 'admin') a SET u.password_hash = a.h");
  await conn.end();
  await require(path.join(server, 'src', 'config', 'db')).pool.end();
  console.log('Demo data is ready.');
})().catch((err) => { console.error('Could not prepare the demo:', err.message); process.exit(1); });
