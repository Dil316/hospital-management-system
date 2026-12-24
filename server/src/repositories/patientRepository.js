const { query } = require('../config/db');

const COLUMNS = `p.patient_id, p.patient_code, p.full_name, DATE_FORMAT(p.date_of_birth, '%Y-%m-%d') AS date_of_birth, p.gender,
  p.nic, p.phone, p.address, p.emergency_name, p.emergency_phone, p.blood_group, p.allergies, p.is_active, p.created_at, p.updated_at`;

module.exports = {
  // PM-05: search by ID, name, NIC or phone, including partial matches.
  list: async ({ search, includeInactive, limit, offset }) => {
    const like = `%${search || ''}%`;
    const where = `WHERE (p.patient_code LIKE ? OR p.full_name LIKE ? OR p.nic LIKE ? OR p.phone LIKE ?)
                   ${includeInactive ? '' : 'AND p.is_active = 1'}`;
    const params = [like, like, like, like];
    const rows = await query(
      `SELECT ${COLUMNS},
              (SELECT MAX(a.appt_date) FROM appointments a WHERE a.patient_id = p.patient_id AND a.status = 'Completed') AS last_visit
         FROM patients p ${where} ORDER BY p.patient_id DESC LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
      params
    );
    const [{ total }] = await query(`SELECT COUNT(*) AS total FROM patients p ${where}`, params);
    return { rows, total };
  },

  findById: async (id, conn) => (await query(`SELECT ${COLUMNS} FROM patients p WHERE p.patient_id = ?`, [id], conn))[0],

  findByNic: async (nic, excludeId = 0) =>
    (await query(`SELECT patient_id, patient_code, full_name FROM patients WHERE nic = ? AND patient_id <> ?`, [nic, excludeId]))[0],

  // PM-03: same name + date of birth + phone.
  findSimilar: (fullName, dob, phone, excludeId = 0) =>
    query(
      `SELECT patient_id, patient_code, full_name FROM patients
        WHERE full_name = ? AND date_of_birth = ? AND phone = ? AND patient_id <> ?`,
      [fullName, dob, phone, excludeId]
    ),

  // Highest code this year, locked so two receptionists never get the same number (BR-01).
  lastCodeForYear: async (year, conn) =>
    (await query(
      `SELECT patient_code FROM patients WHERE patient_code LIKE ? ORDER BY patient_code DESC LIMIT 1 FOR UPDATE`,
      [`P-${year}-%`],
      conn
    ))[0]?.patient_code,

  create: async (code, data, userId, conn) =>
    (await query(
      `INSERT INTO patients (patient_code, full_name, date_of_birth, gender, nic, phone, address, emergency_name,
                             emergency_phone, blood_group, allergies, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [code, data.fullName, data.dateOfBirth, data.gender, data.nic || null, data.phone, data.address || null,
        data.emergencyName || null, data.emergencyPhone || null, data.bloodGroup || null, data.allergies || null, userId],
      conn
    )).insertId,

  update: (id, data) =>
    query(
      `UPDATE patients SET full_name = ?, date_of_birth = ?, gender = ?, nic = ?, phone = ?, address = ?, emergency_name = ?,
              emergency_phone = ?, blood_group = ?, allergies = ? WHERE patient_id = ?`,
      [data.fullName, data.dateOfBirth, data.gender, data.nic || null, data.phone, data.address || null, data.emergencyName || null,
        data.emergencyPhone || null, data.bloodGroup || null, data.allergies || null, id]
    ),

  setActive: (id, isActive) => query(`UPDATE patients SET is_active = ? WHERE patient_id = ?`, [isActive, id]),

  addDocument: async (d) =>
    (await query(
      `INSERT INTO patient_documents (patient_id, visit_id, title, file_path, mime_type, file_size_kb, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [d.patientId, d.visitId || null, d.title, d.filePath, d.mimeType, d.sizeKb, d.uploadedBy]
    )).insertId,

  documents: (patientId) =>
    query(
      `SELECT pd.document_id, pd.title, pd.mime_type, pd.file_size_kb, pd.uploaded_at, u.full_name AS uploaded_by
         FROM patient_documents pd JOIN users u ON u.user_id = pd.uploaded_by
        WHERE pd.patient_id = ? ORDER BY pd.uploaded_at DESC`,
      [patientId]
    ),

  findDocument: async (patientId, documentId) =>
    (await query(`SELECT * FROM patient_documents WHERE patient_id = ? AND document_id = ?`, [patientId, documentId]))[0],

  // PM-06: one timeline. Visits, lab, admissions and bills fill in as later increments add them.
  history: (patientId) =>
    query(
      `SELECT * FROM (
         SELECT 'Appointment' AS type, a.appointment_id AS ref_id, CONCAT(a.appt_date, ' ', TIME_FORMAT(a.slot_time, '%H:%i')) AS event_at,
                CONCAT('Appointment with ', d.full_name) AS title, dep.name AS detail, a.status
           FROM appointments a JOIN doctors d ON d.doctor_id = a.doctor_id JOIN departments dep ON dep.department_id = d.department_id
          WHERE a.patient_id = ?
         UNION ALL
         SELECT 'Visit', v.visit_id, DATE_FORMAT(v.visit_at, '%Y-%m-%d %H:%i'), CONCAT('Consultation, ', d.full_name), v.diagnosis, v.status
           FROM visits v JOIN doctors d ON d.doctor_id = v.doctor_id WHERE v.patient_id = ?
         UNION ALL
         SELECT 'Lab', l.request_id, DATE_FORMAT(l.requested_at, '%Y-%m-%d %H:%i'), 'Laboratory request', l.sample_code, l.status
           FROM lab_requests l WHERE l.patient_id = ?
         UNION ALL
         SELECT 'Admission', ad.admission_id, DATE_FORMAT(ad.admitted_at, '%Y-%m-%d %H:%i'), 'Admitted', ad.reason, ad.status
           FROM admissions ad WHERE ad.patient_id = ?
         UNION ALL
         SELECT 'Bill', b.bill_id, DATE_FORMAT(b.created_at, '%Y-%m-%d %H:%i'), CONCAT('Bill ', COALESCE(b.invoice_no, '(not invoiced)')),
                CONCAT('LKR ', FORMAT(b.total, 2)), b.status
           FROM bills b WHERE b.patient_id = ?
       ) t ORDER BY event_at DESC LIMIT 200`,
      [patientId, patientId, patientId, patientId, patientId]
    ),
};
