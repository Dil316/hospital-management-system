const { query } = require('../config/db');

const COLUMNS = `v.visit_id, v.patient_id, v.doctor_id, v.appointment_id, v.admission_id, v.visit_type, v.symptoms, v.diagnosis,
  v.treatment_notes, v.status, DATE_FORMAT(v.visit_at, '%Y-%m-%d %H:%i') AS visit_at,
  DATE_FORMAT(v.completed_at, '%Y-%m-%d %H:%i') AS completed_at,
  p.patient_code, p.full_name AS patient_name, DATE_FORMAT(p.date_of_birth, '%Y-%m-%d') AS date_of_birth, p.gender,
  p.allergies, p.blood_group, d.full_name AS doctor_name, d.specialisation, d.registration_no, dep.name AS department_name`;
const FROM = `FROM visits v JOIN patients p ON p.patient_id = v.patient_id JOIN doctors d ON d.doctor_id = v.doctor_id
  JOIN departments dep ON dep.department_id = d.department_id`;

module.exports = {
  findById: async (id, conn) => (await query(`SELECT ${COLUMNS} ${FROM} WHERE v.visit_id = ?`, [id], conn))[0],
  findByAppointment: async (appointmentId, conn) =>
    (await query(`SELECT visit_id FROM visits WHERE appointment_id = ?`, [appointmentId], conn))[0],

  create: async (v, conn) =>
    (await query(
      `INSERT INTO visits (patient_id, doctor_id, appointment_id, admission_id, visit_type) VALUES (?, ?, ?, ?, ?)`,
      [v.patientId, v.doctorId, v.appointmentId || null, v.admissionId || null, v.visitType || 'OPD'],
      conn
    )).insertId,

  updateNotes: (id, n, conn) =>
    query(`UPDATE visits SET symptoms = ?, diagnosis = ?, treatment_notes = ? WHERE visit_id = ?`,
      [n.symptoms || null, n.diagnosis || null, n.treatmentNotes || null, id], conn),

  setField: (id, column, value, conn) => query(`UPDATE visits SET ${column} = ? WHERE visit_id = ?`, [value, id], conn),

  complete: (id, conn) => query(`UPDATE visits SET status = 'Completed', completed_at = NOW() WHERE visit_id = ?`, [id], conn),

  // Today's consultation queue: appointments that have arrived, with their visit if one is open.
  queue: (date, doctorId) =>
    query(
      `SELECT a.appointment_id, TIME_FORMAT(a.slot_time, '%H:%i') AS slot_time, a.queue_no, a.status AS appointment_status,
              p.patient_id, p.patient_code, p.full_name AS patient_name, p.allergies, d.doctor_id, d.full_name AS doctor_name,
              v.visit_id, v.status AS visit_status,
              (SELECT COUNT(*) FROM vital_signs vs WHERE vs.visit_id = v.visit_id) AS vitals_count,
              (SELECT COUNT(*) FROM lab_requests l WHERE l.visit_id = v.visit_id AND l.status = 'Completed') AS lab_done,
              (SELECT COUNT(*) FROM lab_requests l WHERE l.visit_id = v.visit_id) AS lab_total
         FROM appointments a JOIN patients p ON p.patient_id = a.patient_id JOIN doctors d ON d.doctor_id = a.doctor_id
         LEFT JOIN visits v ON v.appointment_id = a.appointment_id
        WHERE a.appt_date = ? AND a.status IN ('CheckedIn', 'InConsultation', 'Completed') ${doctorId ? 'AND a.doctor_id = ?' : ''}
        ORDER BY FIELD(a.status, 'InConsultation', 'CheckedIn', 'Completed'), a.slot_time`,
      doctorId ? [date, doctorId] : [date]
    ),

  vitals: (visitId, conn) =>
    query(
      `SELECT vs.vital_id, vs.bp_systolic, vs.bp_diastolic, vs.temperature_c, vs.pulse_bpm, vs.weight_kg, vs.height_cm, vs.notes,
              DATE_FORMAT(vs.recorded_at, '%Y-%m-%d %H:%i') AS recorded_at, u.full_name AS recorded_by
         FROM vital_signs vs JOIN users u ON u.user_id = vs.recorded_by WHERE vs.visit_id = ? ORDER BY vs.recorded_at DESC`,
      [visitId], conn
    ),
  addVitals: async (visitId, v, userId) =>
    (await query(
      `INSERT INTO vital_signs (visit_id, bp_systolic, bp_diastolic, temperature_c, pulse_bpm, weight_kg, height_cm, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [visitId, v.bpSystolic ?? null, v.bpDiastolic ?? null, v.temperatureC ?? null, v.pulseBpm ?? null, v.weightKg ?? null,
        v.heightCm ?? null, v.notes || null, userId]
    )).insertId,

  prescriptions: async (visitId) => {
    const pres = await query(
      `SELECT prescription_id, status, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at FROM prescriptions
        WHERE visit_id = ? ORDER BY prescription_id`, [visitId]);
    if (!pres.length) return [];
    const items = await query(
      `SELECT pi.item_id, pi.prescription_id, pi.medicine_id, m.name AS medicine_name, m.form, m.strength, pi.dose, pi.frequency,
              pi.duration_days, pi.quantity, pi.quantity_dispensed, pi.instructions
         FROM prescription_items pi JOIN medicines m ON m.medicine_id = pi.medicine_id
        WHERE pi.prescription_id IN (${pres.map(() => '?').join(',')}) ORDER BY pi.item_id`,
      pres.map((p) => p.prescription_id));
    return pres.map((p) => ({ ...p, items: items.filter((i) => i.prescription_id === p.prescription_id) }));
  },
  findPrescription: async (id) =>
    (await query(`SELECT p.*, v.status AS visit_status FROM prescriptions p JOIN visits v ON v.visit_id = p.visit_id
                   WHERE p.prescription_id = ?`, [id]))[0],
  createPrescription: async (visitId, doctorId, conn) =>
    (await query(`INSERT INTO prescriptions (visit_id, doctor_id) VALUES (?, ?)`, [visitId, doctorId], conn)).insertId,
  addPrescriptionItem: (prescriptionId, i, conn) =>
    query(
      `INSERT INTO prescription_items (prescription_id, medicine_id, dose, frequency, duration_days, quantity, instructions)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [prescriptionId, i.medicineId, i.dose, i.frequency, i.durationDays, i.quantity, i.instructions || null], conn),
  deletePrescription: async (id, conn) => {
    await query(`DELETE FROM prescription_items WHERE prescription_id = ?`, [id], conn);
    await query(`DELETE FROM prescriptions WHERE prescription_id = ?`, [id], conn);
  },

  documents: (visitId) =>
    query(`SELECT document_id, title, mime_type, file_size_kb, DATE_FORMAT(uploaded_at, '%Y-%m-%d %H:%i') AS uploaded_at
             FROM patient_documents WHERE visit_id = ? ORDER BY uploaded_at DESC`, [visitId]),
};
