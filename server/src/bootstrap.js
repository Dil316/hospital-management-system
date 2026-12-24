// Creates the first administrator on first start (HMS-06 section 5.2).
// The password comes from ADMIN_PASSWORD in .env and is stored only as a bcrypt hash.
const { query } = require('./config/db');
const { adminPassword } = require('./config/env');
const { hashPassword } = require('./services/authService');

module.exports = async function bootstrap() {
  const [{ n }] = await query(
    `SELECT COUNT(*) AS n FROM users u JOIN roles r ON r.role_id = u.role_id WHERE r.role_name = 'Admin'`
  );
  if (n > 0) return;

  if (!adminPassword || adminPassword.length < 8 || !/[A-Za-z]/.test(adminPassword) || !/[0-9]/.test(adminPassword)) {
    throw new Error('No administrator exists yet. Set ADMIN_PASSWORD in server/.env (8+ characters, letters and numbers), then start again.');
  }
  const [role] = await query(`SELECT role_id FROM roles WHERE role_name = 'Admin'`);
  if (!role) throw new Error('Roles are missing. Run database/schema.sql first.');

  await query(
    `INSERT INTO users (username, password_hash, full_name, role_id) VALUES ('admin', ?, 'System Administrator', ?)`,
    [await hashPassword(adminPassword), role.role_id]
  );
  console.log('Created first administrator: username "admin". Change the password after first login,');
  console.log('then remove ADMIN_PASSWORD from server/.env.');
};
