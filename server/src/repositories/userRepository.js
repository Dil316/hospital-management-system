// SQL for users and roles only (no business rules here).
const { query } = require('../config/db');

const SAFE_COLUMNS = `u.user_id, u.username, u.full_name, u.email, u.role_id, r.role_name,
  u.is_active, u.locked_until, u.last_login_at, u.created_at`;

module.exports = {
  findByUsername: async (username) =>
    (await query(
      `SELECT u.*, r.role_name FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.username = ?`,
      [username]
    ))[0],

  findById: async (id) =>
    (await query(`SELECT ${SAFE_COLUMNS} FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.user_id = ?`, [id]))[0],

  findHashById: async (id) => (await query(`SELECT password_hash FROM users WHERE user_id = ?`, [id]))[0],

  list: async ({ search, limit, offset }) => {
    const like = `%${search || ''}%`;
    const rows = await query(
      `SELECT ${SAFE_COLUMNS} FROM users u JOIN roles r ON r.role_id = u.role_id
        WHERE u.username LIKE ? OR u.full_name LIKE ?
        ORDER BY u.full_name LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
      [like, like]
    );
    const [{ total }] = await query(
      `SELECT COUNT(*) AS total FROM users u WHERE u.username LIKE ? OR u.full_name LIKE ?`,
      [like, like]
    );
    return { rows, total };
  },

  create: async ({ username, passwordHash, fullName, email, roleId }) =>
    (await query(
      `INSERT INTO users (username, password_hash, full_name, email, role_id) VALUES (?, ?, ?, ?, ?)`,
      [username, passwordHash, fullName, email || null, roleId]
    )).insertId,

  update: (id, { fullName, email, roleId }) =>
    query(`UPDATE users SET full_name = ?, email = ?, role_id = ? WHERE user_id = ?`, [fullName, email || null, roleId, id]),

  setActive: (id, isActive) => query(`UPDATE users SET is_active = ? WHERE user_id = ?`, [isActive, id]),

  setPassword: (id, hash) =>
    query(`UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL WHERE user_id = ?`, [hash, id]),

  recordFailure: (id, attempts, lockedUntil) =>
    query(`UPDATE users SET failed_attempts = ?, locked_until = ? WHERE user_id = ?`, [attempts, lockedUntil, id]),

  recordLogin: (id) =>
    query(`UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = NOW() WHERE user_id = ?`, [id]),

  roles: () => query(`SELECT role_id, role_name FROM roles ORDER BY role_id`),

  roleById: async (id) => (await query(`SELECT role_id, role_name FROM roles WHERE role_id = ?`, [id]))[0],

  countAdmins: async () =>
    (await query(`SELECT COUNT(*) AS n FROM users u JOIN roles r ON r.role_id = u.role_id
                  WHERE r.role_name = 'Admin' AND u.is_active = 1`))[0].n,
};
