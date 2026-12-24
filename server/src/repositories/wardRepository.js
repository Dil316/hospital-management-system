// Wards, beds and admissions (IP-01 to IP-10).
const { query } = require('../config/db');

const ADM_COLUMNS = `a.admission_id, a.patient_id, a.doctor_id, a.bed_id, a.reason, a.status, a.discharge_summary, a.follow_up,
  DATE_FORMAT(a.admitted_at, '%Y-%m-%d %H:%i') AS admitted_at, DATE_FORMAT(a.discharged_at, '%Y-%m-%d %H:%i') AS discharged_at,
  GREATEST(1, DATEDIFF(COALESCE(a.discharged_at, NOW()), a.admitted_at)) AS days,
  p.patient_code, p.full_name AS patient_name, p.gender, DATE_FORMAT(p.date_of_birth, '%Y-%m-%d') AS date_of_birth, p.phone AS patient_phone,
  d.full_name AS doctor_name, b.bed_no, w.ward_id, w.name AS ward_name, w.ward_type, w.daily_rate`;
const ADM_FROM = `FROM admissions a JOIN patients p ON p.patient_id = a.patient_id JOIN doctors d ON d.doctor_id = a.doctor_id
  JOIN beds b ON b.bed_id = a.bed_id JOIN wards w ON w.ward_id = b.ward_id`;

module.exports = {
  // IP-03: bed counts per ward.
  wards: (includeInactive) =>
    query(`SELECT w.ward_id, w.name, w.ward_type, w.daily_rate, w.is_active,
                  COUNT(b.bed_id) AS beds,
                  COALESCE(SUM(b.status = 'Available'), 0) AS available,
                  COALESCE(SUM(b.status = 'Occupied'), 0) AS occupied,
                  COALESCE(SUM(b.status = 'Maintenance'), 0) AS maintenance
             FROM wards w LEFT JOIN beds b ON b.ward_id = w.ward_id
            ${includeInactive ? '' : 'WHERE w.is_active = 1'} GROUP BY w.ward_id ORDER BY w.name`),
  findWard: async (id) => (await query(`SELECT * FROM wards WHERE ward_id = ?`, [id]))[0],
  createWard: async (w) =>
    (await query(`INSERT INTO wards (name, ward_type, daily_rate) VALUES (?, ?, ?)`, [w.name, w.wardType, w.dailyRate])).insertId,
  updateWard: (id, w) =>
    query(`UPDATE wards SET name = ?, ward_type = ?, daily_rate = ?, is_active = ? WHERE ward_id = ?`, [w.name, w.wardType, w.dailyRate, w.isActive, id]),
  beds: (wardId) =>
    query(`SELECT b.bed_id, b.bed_no, b.status, a.admission_id, p.patient_code, p.full_name AS patient_name,
                  DATE_FORMAT(a.admitted_at, '%Y-%m-%d') AS admitted_on
             FROM beds b LEFT JOIN admissions a ON a.occupied_bed = b.bed_id LEFT JOIN patients p ON p.patient_id = a.patient_id
            WHERE b.ward_id = ? ORDER BY LENGTH(b.bed_no), b.bed_no`, [wardId]),
  availableBeds: () =>
    query(`SELECT b.bed_id, b.bed_no, w.ward_id, w.name AS ward_name, w.ward_type, w.daily_rate
             FROM beds b JOIN wards w ON w.ward_id = b.ward_id
            WHERE b.status = 'Available' AND w.is_active = 1 ORDER BY w.name, LENGTH(b.bed_no), b.bed_no`),
  findBed: async (id, conn) =>
    (await query(`SELECT b.*, w.is_active AS ward_active, w.name AS ward_name FROM beds b JOIN wards w ON w.ward_id = b.ward_id
                   WHERE b.bed_id = ? ${conn ? 'FOR UPDATE' : ''}`, [id], conn))[0],
  addBed: async (wardId, bedNo) => (await query(`INSERT INTO beds (ward_id, bed_no) VALUES (?, ?)`, [wardId, bedNo])).insertId,
  setBedStatus: (id, status, conn) => query(`UPDATE beds SET status = ? WHERE bed_id = ?`, [status, id], conn),

  // IP-10: inpatients, optionally by ward.
  admissions: async ({ status, wardId, search, limit, offset }) => {
    const where = [];
    const params = [];
    if (status) { where.push('a.status = ?'); params.push(status); }
    if (wardId) { where.push('w.ward_id = ?'); params.push(wardId); }
    if (search) { where.push('(p.full_name LIKE ? OR p.patient_code LIKE ? OR p.phone LIKE ?)'); params.push(...Array(3).fill(`%${search}%`)); }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await query(`SELECT ${ADM_COLUMNS} ${ADM_FROM} ${clause}
                               ORDER BY a.status = 'Admitted' DESC, w.name, a.admitted_at DESC LIMIT ${Number(limit)} OFFSET ${Number(offset)}`, params);
    const [{ total }] = await query(`SELECT COUNT(*) AS total ${ADM_FROM} ${clause}`, params);
    return { rows, total };
  },
  findAdmission: async (id, conn) => (await query(`SELECT ${ADM_COLUMNS} ${ADM_FROM} WHERE a.admission_id = ? ${conn ? 'FOR UPDATE' : ''}`, [id], conn))[0],
  currentAdmissionOf: async (patientId, conn) =>
    (await query(`SELECT admission_id FROM admissions WHERE patient_id = ? AND status = 'Admitted' LIMIT 1`, [patientId], conn))[0],
  createAdmission: async (a, conn) =>
    (await query(`INSERT INTO admissions (patient_id, doctor_id, bed_id, admitted_at, reason) VALUES (?, ?, ?, ?, ?)`,
      [a.patientId, a.doctorId, a.bedId, a.admittedAt, a.reason], conn)).insertId,
  discharge: (id, d, conn) =>
    query(`UPDATE admissions SET status = 'Discharged', discharged_at = NOW(), discharge_summary = ?, follow_up = ? WHERE admission_id = ?`,
      [d.summary, d.followUp || null, id], conn),

  // Bed-charge lines already on this admission's bills (IP-08).
  bedCharges: (admissionId, conn) =>
    query(`SELECT bi.bill_item_id, bi.quantity, bi.source_table, b.bill_id, b.invoice_no, b.status
             FROM bill_items bi JOIN bills b ON b.bill_id = bi.bill_id
            WHERE b.admission_id = ? AND bi.item_type = 'Admission' AND b.status <> 'Cancelled' ORDER BY bi.bill_item_id`, [admissionId], conn),
  setItemQuantity: (itemId, qty, conn) => query(`UPDATE bill_items SET quantity = ? WHERE bill_item_id = ?`, [qty, itemId], conn),
  admissionBills: (admissionId, conn) =>
    query(`SELECT bill_id, invoice_no, status, total, amount_paid, (total - amount_paid) AS balance
             FROM bills WHERE admission_id = ? ORDER BY bill_id`, [admissionId], conn),
};
