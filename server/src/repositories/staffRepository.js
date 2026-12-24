// Employees, attendance and leave (SM-01 to SM-08).
const { query } = require('../config/db');

const EMP_COLUMNS = `e.employee_id, e.user_id, e.department_id, e.full_name, e.nic, e.designation, e.phone, e.email, e.address,
  DATE_FORMAT(e.joined_on, '%Y-%m-%d') AS joined_on, e.is_active, dep.name AS department_name, u.username, r.role_name AS user_role`;
const EMP_FROM = `FROM employees e JOIN departments dep ON dep.department_id = e.department_id
  LEFT JOIN users u ON u.user_id = e.user_id LEFT JOIN roles r ON r.role_id = u.role_id`;

module.exports = {
  list: async ({ search, departmentId, includeInactive, limit, offset }) => {
    const where = [];
    const params = [];
    if (!includeInactive) where.push('e.is_active = 1');
    if (departmentId) { where.push('e.department_id = ?'); params.push(departmentId); }
    if (search) { where.push('(e.full_name LIKE ? OR e.nic LIKE ? OR e.phone LIKE ? OR e.designation LIKE ?)'); params.push(...Array(4).fill(`%${search}%`)); }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await query(`SELECT ${EMP_COLUMNS} ${EMP_FROM} ${clause} ORDER BY e.full_name LIMIT ${Number(limit)} OFFSET ${Number(offset)}`, params);
    const [{ total }] = await query(`SELECT COUNT(*) AS total ${EMP_FROM} ${clause}`, params);
    return { rows, total };
  },
  findById: async (id) => (await query(`SELECT ${EMP_COLUMNS} ${EMP_FROM} WHERE e.employee_id = ?`, [id]))[0],
  create: async (e) =>
    (await query(`INSERT INTO employees (user_id, department_id, full_name, nic, designation, phone, email, address, joined_on)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [e.userId || null, e.departmentId, e.fullName, e.nic, e.designation, e.phone, e.email || null, e.address || null, e.joinedOn])).insertId,
  update: (id, e) =>
    query(`UPDATE employees SET user_id = ?, department_id = ?, full_name = ?, nic = ?, designation = ?, phone = ?, email = ?, address = ?, joined_on = ?
            WHERE employee_id = ?`,
      [e.userId || null, e.departmentId, e.fullName, e.nic, e.designation, e.phone, e.email || null, e.address || null, e.joinedOn, id]),
  setActive: (id, active) => query(`UPDATE employees SET is_active = ? WHERE employee_id = ?`, [active, id]),
  // SM-08: logins not yet linked to another employee.
  unlinkedUsers: (employeeId) =>
    query(`SELECT u.user_id, u.username, u.full_name, r.role_name FROM users u JOIN roles r ON r.role_id = u.role_id
            WHERE u.is_active = 1 AND u.user_id NOT IN (SELECT user_id FROM employees WHERE user_id IS NOT NULL AND employee_id <> ?)
            ORDER BY u.full_name`, [employeeId || 0]),

  // SM-04: one row per active employee for the day, with any times recorded.
  attendanceDay: (date) =>
    query(`SELECT e.employee_id, e.full_name, e.designation, dep.name AS department_name,
                  TIME_FORMAT(a.time_in, '%H:%i') AS time_in, TIME_FORMAT(a.time_out, '%H:%i') AS time_out,
                  (SELECT l.leave_type FROM leaves l WHERE l.employee_id = e.employee_id AND l.status = 'Approved'
                      AND ? BETWEEN l.start_date AND l.end_date LIMIT 1) AS on_leave
             FROM employees e JOIN departments dep ON dep.department_id = e.department_id
             LEFT JOIN attendance a ON a.employee_id = e.employee_id AND a.work_date = ?
            WHERE e.is_active = 1 ORDER BY dep.name, e.full_name`, [date, date]),
  saveAttendance: (a) =>
    query(`INSERT INTO attendance (employee_id, work_date, time_in, time_out) VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE time_in = VALUES(time_in), time_out = VALUES(time_out)`,
      [a.employeeId, a.date, a.timeIn || null, a.timeOut || null]),
  attendanceOf: (employeeId) =>
    query(`SELECT DATE_FORMAT(work_date, '%Y-%m-%d') AS work_date, TIME_FORMAT(time_in, '%H:%i') AS time_in, TIME_FORMAT(time_out, '%H:%i') AS time_out
             FROM attendance WHERE employee_id = ? ORDER BY work_date DESC LIMIT 31`, [employeeId]),

  leaves: ({ status, employeeId }) => {
    const where = [];
    const params = [];
    if (status) { where.push('l.status = ?'); params.push(status); }
    if (employeeId) { where.push('l.employee_id = ?'); params.push(employeeId); }
    return query(`SELECT l.leave_id, l.employee_id, e.full_name, e.designation, l.leave_type, DATE_FORMAT(l.start_date, '%Y-%m-%d') AS start_date,
                         DATE_FORMAT(l.end_date, '%Y-%m-%d') AS end_date, DATEDIFF(l.end_date, l.start_date) + 1 AS days, l.reason, l.status,
                         u.full_name AS decided_by
                    FROM leaves l JOIN employees e ON e.employee_id = l.employee_id LEFT JOIN users u ON u.user_id = l.decided_by
                   ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY l.start_date DESC LIMIT 200`, params);
  },
  findLeave: async (id) => (await query(`SELECT * FROM leaves WHERE leave_id = ?`, [id]))[0],
  overlappingLeave: async (employeeId, start, end) =>
    (await query(`SELECT leave_id FROM leaves WHERE employee_id = ? AND status <> 'Rejected' AND start_date <= ? AND end_date >= ? LIMIT 1`,
      [employeeId, end, start]))[0],
  createLeave: async (l) =>
    (await query(`INSERT INTO leaves (employee_id, leave_type, start_date, end_date, reason) VALUES (?, ?, ?, ?, ?)`,
      [l.employeeId, l.leaveType, l.startDate, l.endDate, l.reason || null])).insertId,
  decideLeave: (id, status, userId) => query(`UPDATE leaves SET status = ?, decided_by = ? WHERE leave_id = ?`, [status, userId, id]),
};
