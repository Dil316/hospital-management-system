const { query } = require('../config/db');

const REQ_COLUMNS = `l.request_id, l.visit_id, l.patient_id, l.doctor_id, l.sample_code, l.status,
  DATE_FORMAT(l.requested_at, '%Y-%m-%d %H:%i') AS requested_at, DATE_FORMAT(l.collected_at, '%Y-%m-%d %H:%i') AS collected_at,
  DATE_FORMAT(l.completed_at, '%Y-%m-%d %H:%i') AS completed_at, cu.full_name AS collected_by_name,
  p.patient_code, p.full_name AS patient_name, DATE_FORMAT(p.date_of_birth, '%Y-%m-%d') AS date_of_birth, p.gender,
  d.full_name AS doctor_name`;
const REQ_FROM = `FROM lab_requests l JOIN patients p ON p.patient_id = l.patient_id JOIN doctors d ON d.doctor_id = l.doctor_id
  LEFT JOIN users cu ON cu.user_id = l.collected_by`;

module.exports = {
  // Test catalogue (LB-02)
  tests: (includeInactive) =>
    query(`SELECT test_id, name, sample_type, unit, normal_min, normal_max, price, is_active FROM lab_tests
            ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY name`),
  findTest: async (id) => (await query(`SELECT * FROM lab_tests WHERE test_id = ?`, [id]))[0],
  testsByIds: (ids, conn) =>
    query(`SELECT * FROM lab_tests WHERE is_active = 1 AND test_id IN (${ids.map(() => '?').join(',')})`, ids, conn),
  createTest: async (t) =>
    (await query(`INSERT INTO lab_tests (name, sample_type, unit, normal_min, normal_max, price) VALUES (?, ?, ?, ?, ?, ?)`,
      [t.name, t.sampleType, t.unit || null, t.normalMin ?? null, t.normalMax ?? null, t.price])).insertId,
  updateTest: (id, t) =>
    query(`UPDATE lab_tests SET name = ?, sample_type = ?, unit = ?, normal_min = ?, normal_max = ?, price = ?, is_active = ?
            WHERE test_id = ?`,
      [t.name, t.sampleType, t.unit || null, t.normalMin ?? null, t.normalMax ?? null, t.price, t.isActive, id]),

  // Requests
  createRequest: async (r, conn) =>
    (await query(`INSERT INTO lab_requests (visit_id, patient_id, doctor_id) VALUES (?, ?, ?)`,
      [r.visitId, r.patientId, r.doctorId], conn)).insertId,
  addResultRow: async (requestId, test, conn) =>
    (await query(`INSERT INTO lab_results (request_id, test_id, unit, price) VALUES (?, ?, ?, ?)`,
      [requestId, test.test_id, test.unit, test.price], conn)).insertId,

  findRequest: async (id, conn) => (await query(`SELECT ${REQ_COLUMNS} ${REQ_FROM} WHERE l.request_id = ?`, [id], conn))[0],
  results: (requestId, conn) =>
    query(
      `SELECT r.result_id, r.test_id, t.name AS test_name, t.sample_type, r.result_value, COALESCE(r.unit, t.unit) AS unit,
              t.normal_min, t.normal_max, r.is_abnormal, r.remarks, r.price, DATE_FORMAT(r.entered_at, '%Y-%m-%d %H:%i') AS entered_at,
              u.full_name AS entered_by
         FROM lab_results r JOIN lab_tests t ON t.test_id = r.test_id LEFT JOIN users u ON u.user_id = r.entered_by
        WHERE r.request_id = ? ORDER BY t.name`,
      [requestId], conn),

  list: async ({ status, from, to, doctorId, visitId, limit, offset }) => {
    const where = [];
    const params = [];
    if (status) { where.push('l.status = ?'); params.push(status); }
    if (from) { where.push('l.requested_at >= ?'); params.push(`${from} 00:00:00`); }
    if (to) { where.push('l.requested_at <= ?'); params.push(`${to} 23:59:59`); }
    if (doctorId) { where.push('l.doctor_id = ?'); params.push(doctorId); }
    if (visitId) { where.push('l.visit_id = ?'); params.push(visitId); }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await query(
      `SELECT ${REQ_COLUMNS},
              (SELECT GROUP_CONCAT(t.name ORDER BY t.name SEPARATOR ', ') FROM lab_results r JOIN lab_tests t ON t.test_id = r.test_id
                WHERE r.request_id = l.request_id) AS tests,
              (SELECT COUNT(*) FROM lab_results r WHERE r.request_id = l.request_id AND r.is_abnormal = 1) AS abnormal_count
         ${REQ_FROM} ${clause}
        ORDER BY FIELD(l.status, 'Requested', 'SampleCollected', 'InProgress', 'Completed'), l.requested_at
        LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
      params);
    const [{ total }] = await query(`SELECT COUNT(*) AS total FROM lab_requests l ${clause}`, params);
    return { rows, total };
  },

  // Sample code S-YYYYMMDD-NNN, unique (BR-01); the row lock stops two collections getting the same number.
  lastSampleCodeForDay: async (prefix, conn) =>
    (await query(`SELECT sample_code FROM lab_requests WHERE sample_code LIKE ? ORDER BY sample_code DESC LIMIT 1 FOR UPDATE`,
      [`${prefix}%`], conn))[0]?.sample_code,
  collect: (id, code, userId, conn) =>
    query(`UPDATE lab_requests SET sample_code = ?, status = 'SampleCollected', collected_at = NOW(), collected_by = ? WHERE request_id = ?`,
      [code, userId, id], conn),
  setResult: (resultId, r, userId, conn) =>
    query(`UPDATE lab_results SET result_value = ?, is_abnormal = ?, remarks = ?, entered_by = ?, entered_at = NOW() WHERE result_id = ?`,
      [r.value, r.isAbnormal, r.remarks || null, userId, resultId], conn),
  setStatus: (id, status, conn) =>
    query(`UPDATE lab_requests SET status = ?, completed_at = ${status === 'Completed' ? 'NOW()' : 'NULL'} WHERE request_id = ?`,
      [status, id], conn),
};
