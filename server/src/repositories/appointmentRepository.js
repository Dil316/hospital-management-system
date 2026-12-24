const { query } = require('../config/db');

const COLUMNS = `a.appointment_id, DATE_FORMAT(a.appt_date, '%Y-%m-%d') AS appt_date, TIME_FORMAT(a.slot_time, '%H:%i') AS slot_time,
  a.queue_no, a.is_walk_in, a.status, a.cancel_reason, a.created_at,
  a.patient_id, p.patient_code, p.full_name AS patient_name, p.phone AS patient_phone, p.allergies,
  a.doctor_id, d.full_name AS doctor_name, dep.name AS department_name`;
const FROM = `FROM appointments a JOIN patients p ON p.patient_id = a.patient_id
  JOIN doctors d ON d.doctor_id = a.doctor_id JOIN departments dep ON dep.department_id = d.department_id`;

module.exports = {
  findById: async (id, conn) => (await query(`SELECT ${COLUMNS} ${FROM} WHERE a.appointment_id = ?`, [id], conn))[0],

  list: async ({ from, to, doctorId, departmentId, patientId, status, limit, offset }) => {
    const where = ['a.appt_date BETWEEN ? AND ?'];
    const params = [from, to];
    if (doctorId) { where.push('a.doctor_id = ?'); params.push(doctorId); }
    if (departmentId) { where.push('d.department_id = ?'); params.push(departmentId); }
    if (patientId) { where.push('a.patient_id = ?'); params.push(patientId); }
    if (status) { where.push('a.status = ?'); params.push(status); }
    const clause = `WHERE ${where.join(' AND ')}`;
    const rows = await query(
      `SELECT ${COLUMNS} ${FROM} ${clause} ORDER BY a.appt_date, a.slot_time, d.full_name LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
      params
    );
    const [{ total }] = await query(`SELECT COUNT(*) AS total ${FROM} ${clause}`, params);
    return { rows, total };
  },

  // Slots already taken (cancelled and no-show slots are free again, BR-03).
  takenSlots: async (doctorId, date, conn) =>
    (await query(
      `SELECT TIME_FORMAT(slot_time, '%H:%i') AS t FROM appointments
        WHERE doctor_id = ? AND appt_date = ? AND status NOT IN ('Cancelled', 'NoShow')`,
      [doctorId, date],
      conn
    )).map((r) => r.t),

  countActiveOn: async (doctorId, date) =>
    (await query(
      `SELECT COUNT(*) AS n FROM appointments WHERE doctor_id = ? AND appt_date = ? AND status NOT IN ('Cancelled','NoShow','Completed')`,
      [doctorId, date]
    ))[0].n,

  create: async (a, conn) =>
    (await query(
      `INSERT INTO appointments (patient_id, doctor_id, appt_date, slot_time, queue_no, is_walk_in, booked_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [a.patientId, a.doctorId, a.date, a.slotTime, a.queueNo, a.isWalkIn ? 1 : 0, a.bookedBy],
      conn
    )).insertId,

  setStatus: (id, status, cancelReason, conn) =>
    query(`UPDATE appointments SET status = ?, cancel_reason = ? WHERE appointment_id = ?`, [status, cancelReason || null, id], conn),

  move: (id, { date, slotTime, queueNo }, conn) =>
    query(`UPDATE appointments SET appt_date = ?, slot_time = ?, queue_no = ? WHERE appointment_id = ?`, [date, slotTime, queueNo, id], conn),

  // Week view counts per doctor per day (AP-08).
  weekSummary: (from, to, departmentId) =>
    query(
      `SELECT DATE_FORMAT(a.appt_date, '%Y-%m-%d') AS appt_date, a.doctor_id, d.full_name AS doctor_name, a.status, COUNT(*) AS n
         FROM appointments a JOIN doctors d ON d.doctor_id = a.doctor_id
        WHERE a.appt_date BETWEEN ? AND ? ${departmentId ? 'AND d.department_id = ?' : ''}
        GROUP BY a.appt_date, a.doctor_id, d.full_name, a.status ORDER BY a.appt_date, d.full_name`,
      departmentId ? [from, to, departmentId] : [from, to]
    ),
};
