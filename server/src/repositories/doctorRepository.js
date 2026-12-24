const { query } = require('../config/db');

const COLUMNS = `d.doctor_id, d.user_id, d.department_id, dep.name AS department_name, d.full_name, d.specialisation,
  d.registration_no, d.phone, d.email, d.consultation_fee, d.is_active, u.username`;
const FROM = `FROM doctors d JOIN departments dep ON dep.department_id = d.department_id JOIN users u ON u.user_id = d.user_id`;

module.exports = {
  list: async ({ search, departmentId, activeOnly, limit, offset }) => {
    const where = ['(d.full_name LIKE ? OR d.specialisation LIKE ? OR d.registration_no LIKE ?)'];
    const like = `%${search || ''}%`;
    const params = [like, like, like];
    if (departmentId) { where.push('d.department_id = ?'); params.push(departmentId); }
    if (activeOnly) where.push('d.is_active = 1');
    const clause = `WHERE ${where.join(' AND ')}`;
    const rows = await query(`SELECT ${COLUMNS} ${FROM} ${clause} ORDER BY d.full_name LIMIT ${Number(limit)} OFFSET ${Number(offset)}`, params);
    const [{ total }] = await query(`SELECT COUNT(*) AS total FROM doctors d ${clause}`, params);
    return { rows, total };
  },
  findById: async (id, conn) => (await query(`SELECT ${COLUMNS} ${FROM} WHERE d.doctor_id = ?`, [id], conn))[0],
  findByUserId: async (userId) => (await query(`SELECT ${COLUMNS} ${FROM} WHERE d.user_id = ?`, [userId]))[0],

  create: async (data, conn) =>
    (await query(
      `INSERT INTO doctors (user_id, department_id, full_name, specialisation, registration_no, phone, email, consultation_fee)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [data.userId, data.departmentId, data.fullName, data.specialisation, data.registrationNo, data.phone, data.email || null, data.consultationFee],
      conn
    )).insertId,

  update: (id, data, conn) =>
    query(
      `UPDATE doctors SET department_id = ?, full_name = ?, specialisation = ?, registration_no = ?, phone = ?, email = ?,
              consultation_fee = ? WHERE doctor_id = ?`,
      [data.departmentId, data.fullName, data.specialisation, data.registrationNo, data.phone, data.email || null, data.consultationFee, id],
      conn
    ),

  setActive: (id, isActive, conn) => query(`UPDATE doctors SET is_active = ? WHERE doctor_id = ?`, [isActive, id], conn),

  schedule: (doctorId, conn) =>
    query(
      `SELECT schedule_id, day_of_week, TIME_FORMAT(start_time, '%H:%i') AS start_time, TIME_FORMAT(end_time, '%H:%i') AS end_time,
              slot_minutes FROM doctor_schedules WHERE doctor_id = ? ORDER BY day_of_week, start_time`,
      [doctorId],
      conn
    ),
  clearSchedule: (doctorId, conn) => query(`DELETE FROM doctor_schedules WHERE doctor_id = ?`, [doctorId], conn),
  addSchedule: (doctorId, s, conn) =>
    query(
      `INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time, slot_minutes) VALUES (?, ?, ?, ?, ?)`,
      [doctorId, s.dayOfWeek, s.startTime, s.endTime, s.slotMinutes],
      conn
    ),

  leaves: (doctorId, fromDate) =>
    query(
      `SELECT leave_id, leave_date, reason FROM doctor_leaves WHERE doctor_id = ? AND leave_date >= ? ORDER BY leave_date`,
      [doctorId, fromDate]
    ),
  isOnLeave: async (doctorId, date, conn) =>
    (await query(`SELECT 1 FROM doctor_leaves WHERE doctor_id = ? AND leave_date = ?`, [doctorId, date], conn)).length > 0,
  addLeave: async (doctorId, { leaveDate, reason }) =>
    (await query(`INSERT INTO doctor_leaves (doctor_id, leave_date, reason) VALUES (?, ?, ?)`, [doctorId, leaveDate, reason || null])).insertId,
  findLeave: async (doctorId, leaveId) =>
    (await query(`SELECT * FROM doctor_leaves WHERE doctor_id = ? AND leave_id = ?`, [doctorId, leaveId]))[0],
  deleteLeave: (leaveId) => query(`DELETE FROM doctor_leaves WHERE leave_id = ?`, [leaveId]),
};
