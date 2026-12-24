const { query } = require('../config/db');

module.exports = {
  insert: ({ userId, action, tableName, recordId, oldValues, newValues, ip }, conn) =>
    query(
      `INSERT INTO audit_logs (user_id, action, table_name, record_id, old_values, new_values, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        userId || null, action, tableName || null, recordId != null ? String(recordId) : null,
        oldValues ? JSON.stringify(oldValues) : null, newValues ? JSON.stringify(newValues) : null, ip || null,
      ],
      conn
    ),

  list: async ({ userId, action, from, to, limit, offset }) => {
    const where = [];
    const params = [];
    if (userId) { where.push('a.user_id = ?'); params.push(userId); }
    if (action) { where.push('a.action = ?'); params.push(action); }
    if (from) { where.push('a.created_at >= ?'); params.push(`${from} 00:00:00`); }
    if (to) { where.push('a.created_at <= ?'); params.push(`${to} 23:59:59`); }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await query(
      `SELECT a.audit_id, a.created_at, a.action, a.table_name, a.record_id, a.old_values, a.new_values,
              a.ip_address, u.username, u.full_name
         FROM audit_logs a LEFT JOIN users u ON u.user_id = a.user_id
         ${clause} ORDER BY a.audit_id DESC LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
      params
    );
    const [{ total }] = await query(`SELECT COUNT(*) AS total FROM audit_logs a ${clause}`, params);
    return { rows, total };
  },
};
