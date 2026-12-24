const { query } = require('../config/db');

module.exports = {
  list: ({ activeOnly } = {}) =>
    query(
      `SELECT d.department_id, d.name, d.description, d.is_active,
              (SELECT COUNT(*) FROM doctors x WHERE x.department_id = d.department_id AND x.is_active = 1) AS doctor_count
         FROM departments d ${activeOnly ? 'WHERE d.is_active = 1' : ''} ORDER BY d.name`
    ),
  findById: async (id) => (await query(`SELECT * FROM departments WHERE department_id = ?`, [id]))[0],
  create: async ({ name, description }) =>
    (await query(`INSERT INTO departments (name, description) VALUES (?, ?)`, [name, description || null])).insertId,
  update: (id, { name, description, isActive }) =>
    query(`UPDATE departments SET name = ?, description = ?, is_active = ? WHERE department_id = ?`, [
      name, description || null, isActive, id,
    ]),
};
