// Read-only queries for reports (RP-01 to RP-06) and the dashboard (DB-01 to DB-07).
const { query } = require('../config/db');

const range = (col) => `${col} >= ? AND ${col} < DATE_ADD(?, INTERVAL 1 DAY)`;
const AGE = `TIMESTAMPDIFF(YEAR, p.date_of_birth, p.created_at)`;
const AGE_GROUP = `CASE WHEN ${AGE} < 15 THEN '0-14' WHEN ${AGE} < 25 THEN '15-24' WHEN ${AGE} < 45 THEN '25-44'
  WHEN ${AGE} < 65 THEN '45-64' ELSE '65+' END`;

module.exports = {
  // RP-01
  patientsByAge: (from, to, gender) =>
    query(`SELECT ${AGE_GROUP} AS age_group, SUM(p.gender = 'Male') AS male, SUM(p.gender = 'Female') AS female,
                  SUM(p.gender = 'Other') AS other, COUNT(*) AS total
             FROM patients p WHERE ${range('p.created_at')} ${gender ? 'AND p.gender = ?' : ''}
            GROUP BY age_group ORDER BY MIN(${AGE})`, [from, to, ...(gender ? [gender] : [])]),
  patientsByDate: (from, to, gender) =>
    query(`SELECT DATE_FORMAT(p.created_at, '%Y-%m-%d') AS date, COUNT(*) AS registrations
             FROM patients p WHERE ${range('p.created_at')} ${gender ? 'AND p.gender = ?' : ''} GROUP BY date ORDER BY date`,
      [from, to, ...(gender ? [gender] : [])]),

  // RP-02
  appointments: (f) => {
    const where = ['a.appt_date BETWEEN ? AND ?'];
    const params = [f.from, f.to];
    if (f.doctorId) { where.push('a.doctor_id = ?'); params.push(f.doctorId); }
    if (f.departmentId) { where.push('d.department_id = ?'); params.push(f.departmentId); }
    if (f.status) { where.push('a.status = ?'); params.push(f.status); }
    const W = `FROM appointments a JOIN doctors d ON d.doctor_id = a.doctor_id JOIN departments dep ON dep.department_id = d.department_id
               JOIN patients p ON p.patient_id = a.patient_id WHERE ${where.join(' AND ')}`;
    return Promise.all([
      query(`SELECT d.full_name AS doctor, dep.name AS department, COUNT(*) AS total, SUM(a.status = 'Completed') AS completed,
                    SUM(a.status IN ('Booked','CheckedIn','InConsultation')) AS open, SUM(a.status = 'Cancelled') AS cancelled,
                    SUM(a.status = 'NoShow') AS no_show, SUM(a.is_walk_in) AS walk_in
               ${W} GROUP BY d.doctor_id ORDER BY total DESC`, params),
      query(`SELECT DATE_FORMAT(a.appt_date, '%Y-%m-%d') AS date, TIME_FORMAT(a.slot_time, '%H:%i') AS time, a.queue_no, p.patient_code,
                    p.full_name AS patient, d.full_name AS doctor, dep.name AS department, a.status
               ${W} ORDER BY a.appt_date, a.slot_time LIMIT 2000`, params),
    ]);
  },

  // RP-03: billed (charges on bills that are not cancelled) by source, and money collected.
  revenueBySource: (from, to) =>
    query(`SELECT bi.item_type AS source, COUNT(*) AS items, SUM(bi.amount) AS billed
             FROM bill_items bi JOIN bills b ON b.bill_id = bi.bill_id
            WHERE b.status <> 'Cancelled' AND ${range('bi.created_at')} GROUP BY bi.item_type ORDER BY billed DESC`, [from, to]),
  discounts: async (from, to) =>
    (await query(`SELECT COALESCE(SUM(discount), 0) AS discounts FROM bills WHERE status <> 'Cancelled' AND discount > 0 AND ${range('created_at')}`, [from, to]))[0].discounts,
  collectedByDay: (from, to) =>
    query(`SELECT DATE_FORMAT(paid_at, '%Y-%m-%d') AS date, SUM(method = 'Cash') AS cash_count,
                  SUM(CASE WHEN method = 'Cash' THEN amount ELSE 0 END) AS cash, SUM(CASE WHEN method = 'Card' THEN amount ELSE 0 END) AS card,
                  SUM(CASE WHEN method = 'BankTransfer' THEN amount ELSE 0 END) AS transfer, SUM(amount) AS total
             FROM payments WHERE ${range('paid_at')} GROUP BY date ORDER BY date`, [from, to]),

  // RP-04
  stock: () =>
    query(`SELECT m.name, m.strength, m.form, m.reorder_level,
                  (SELECT COALESCE(SUM(b.quantity_on_hand), 0) FROM medicine_batches b WHERE b.medicine_id = m.medicine_id AND b.expiry_date >= CURDATE()) AS on_hand,
                  m.unit_price
             FROM medicines m WHERE m.is_active = 1 ORDER BY m.name`),
  expiringBatches: (days) =>
    query(`SELECT m.name, m.strength, b.batch_no, DATE_FORMAT(b.expiry_date, '%Y-%m-%d') AS expiry_date, b.quantity_on_hand,
                  DATEDIFF(b.expiry_date, CURDATE()) AS days_left
             FROM medicine_batches b JOIN medicines m ON m.medicine_id = b.medicine_id
            WHERE b.quantity_on_hand > 0 AND b.expiry_date <= DATE_ADD(CURDATE(), INTERVAL ? DAY) ORDER BY b.expiry_date`, [days]),
  dispensed: (from, to) =>
    query(`SELECT m.name, m.strength, SUM(di.quantity) AS quantity, SUM(di.quantity * di.unit_price) AS value
             FROM dispense_items di JOIN dispenses d ON d.dispense_id = di.dispense_id JOIN medicine_batches b ON b.batch_id = di.batch_id
             JOIN medicines m ON m.medicine_id = b.medicine_id
            WHERE ${range('d.dispensed_at')} GROUP BY m.medicine_id ORDER BY quantity DESC`, [from, to]),

  // RP-05: turnaround = request to completion, in hours.
  labByTest: (from, to, doctorId) =>
    query(`SELECT t.name AS test, COUNT(*) AS requested, SUM(r.status = 'Completed') AS completed,
                  SUM(r.status <> 'Completed') AS pending,
                  ROUND(AVG(CASE WHEN r.status = 'Completed' THEN TIMESTAMPDIFF(MINUTE, r.requested_at, r.completed_at) END) / 60, 1) AS avg_hours
             FROM lab_results lr JOIN lab_requests r ON r.request_id = lr.request_id JOIN lab_tests t ON t.test_id = lr.test_id
            WHERE ${range('r.requested_at')} ${doctorId ? 'AND r.doctor_id = ?' : ''} GROUP BY t.test_id ORDER BY requested DESC`,
      [from, to, ...(doctorId ? [doctorId] : [])]),
  labByStatus: (from, to, doctorId) =>
    query(`SELECT r.status, COUNT(*) AS requests,
                  ROUND(AVG(TIMESTAMPDIFF(MINUTE, r.requested_at, r.completed_at)) / 60, 1) AS avg_hours
             FROM lab_requests r WHERE ${range('r.requested_at')} ${doctorId ? 'AND r.doctor_id = ?' : ''}
            GROUP BY r.status ORDER BY FIELD(r.status, 'Requested', 'SampleCollected', 'InProgress', 'Completed')`,
      [from, to, ...(doctorId ? [doctorId] : [])]),

  // RP-06
  attendance: (from, to) =>
    query(`SELECT e.full_name AS employee, e.designation, dep.name AS department, COUNT(a.attendance_id) AS days_present,
                  ROUND(SUM(CASE WHEN a.time_out IS NOT NULL THEN TIME_TO_SEC(TIMEDIFF(a.time_out, a.time_in)) END) / 3600, 1) AS hours
             FROM employees e JOIN departments dep ON dep.department_id = e.department_id
             LEFT JOIN attendance a ON a.employee_id = e.employee_id AND a.work_date BETWEEN ? AND ?
            WHERE e.is_active = 1 GROUP BY e.employee_id ORDER BY dep.name, e.full_name`, [from, to]),
  leaves: (from, to) =>
    query(`SELECT e.full_name AS employee, l.leave_type, DATE_FORMAT(l.start_date, '%Y-%m-%d') AS start_date,
                  DATE_FORMAT(l.end_date, '%Y-%m-%d') AS end_date, DATEDIFF(l.end_date, l.start_date) + 1 AS days, l.status
             FROM leaves l JOIN employees e ON e.employee_id = l.employee_id
            WHERE l.start_date <= ? AND l.end_date >= ? ORDER BY l.start_date`, [to, from]),

  // Dashboard
  totalPatients: async () => (await query(`SELECT COUNT(*) AS n FROM patients WHERE is_active = 1`))[0].n,
  appointmentsToday: (doctorId) =>
    query(`SELECT status, COUNT(*) AS n FROM appointments WHERE appt_date = CURDATE() ${doctorId ? 'AND doctor_id = ?' : ''} GROUP BY status`,
      doctorId ? [doctorId] : []),
  collected: async () =>
    (await query(`SELECT COALESCE(SUM(CASE WHEN DATE(paid_at) = CURDATE() THEN amount END), 0) AS today,
                         COALESCE(SUM(amount), 0) AS month
                    FROM payments WHERE paid_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01')`))[0],
  // Dashboard charts: money collected per day for the last 7 days (today included), and
  // appointments per department over the last 30 days.
  collectedLast7Days: () =>
    query(`SELECT DATE_FORMAT(paid_at, '%Y-%m-%d') AS date, SUM(amount) AS total
             FROM payments WHERE paid_at >= CURDATE() - INTERVAL 6 DAY GROUP BY date ORDER BY date`),
  appointmentsByDepartment: () =>
    query(`SELECT dep.name AS department, COUNT(a.appointment_id) AS appointments
             FROM departments dep
             LEFT JOIN doctors d ON d.department_id = dep.department_id
             LEFT JOIN appointments a ON a.doctor_id = d.doctor_id AND a.status <> 'Cancelled'
                  AND a.appt_date BETWEEN CURDATE() - INTERVAL 29 DAY AND CURDATE()
            WHERE dep.is_active = 1 GROUP BY dep.department_id ORDER BY appointments DESC, dep.name`),
  outstanding: async () =>
    (await query(`SELECT COUNT(*) AS bills, COALESCE(SUM(total - amount_paid), 0) AS amount FROM bills WHERE status IN ('Unpaid','PartiallyPaid')`))[0],
  // LB-09: results completed in the last 7 days for this doctor's patients, newest first.
  labResultsReady: (doctorId) =>
    query(`SELECT r.request_id, p.patient_code, p.full_name AS patient_name, DATE_FORMAT(r.completed_at, '%Y-%m-%d %H:%i') AS completed_at,
                  (SELECT GROUP_CONCAT(t.name ORDER BY t.name SEPARATOR ', ') FROM lab_results x JOIN lab_tests t ON t.test_id = x.test_id
                    WHERE x.request_id = r.request_id) AS tests,
                  (SELECT COUNT(*) FROM lab_results x WHERE x.request_id = r.request_id AND x.is_abnormal = 1) AS abnormal
             FROM lab_requests r JOIN patients p ON p.patient_id = r.patient_id
            WHERE r.doctor_id = ? AND r.status = 'Completed' AND r.completed_at >= NOW() - INTERVAL 7 DAY
            ORDER BY r.completed_at DESC LIMIT 10`, [doctorId]),
  pendingLab: async (doctorId) =>
    (await query(`SELECT COUNT(*) AS n FROM lab_requests WHERE status <> 'Completed' ${doctorId ? 'AND doctor_id = ?' : ''}`, doctorId ? [doctorId] : []))[0].n,
};
