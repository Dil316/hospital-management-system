// Consultations: open a visit, vitals, notes, prescriptions, lab requests, complete, amend (MR-01 to MR-10).
const { query, withTransaction } = require('../config/db');
const repo = require('../repositories/visitRepository');
const appointmentRepo = require('../repositories/appointmentRepository');
const doctorRepo = require('../repositories/doctorRepository');
const medicineRepo = require('../repositories/medicineRepository');
const auditService = require('./auditService');
const billingService = require('./billingService');
const labService = require('./labService');
const { NotFoundError, ConflictError, ForbiddenError, ValidationError } = require('../utils/errors');
const { nowLocal } = require('../utils/time');

const AMENDABLE = { symptoms: 'symptoms', diagnosis: 'diagnosis', treatmentNotes: 'treatment_notes' };

async function ownDoctorId(user) {
  if (user.role !== 'Doctor') return null;
  const d = await doctorRepo.findByUserId(user.id);
  if (!d) throw new ForbiddenError('No doctor profile is linked to this login.');
  return d.doctor_id;
}

// MR-10: only doctors (their own patients) and nurses see clinical records.
async function access(user, visit, { doctorOnly = false, mustBeOpen = false } = {}) {
  if (!['Doctor', 'Nurse'].includes(user.role)) throw new ForbiddenError();
  if (doctorOnly && user.role !== 'Doctor') throw new ForbiddenError('Only the doctor can do this.');
  // Any doctor may read a patient's past visits (PM-06); only the treating doctor may change one.
  const changing = doctorOnly || mustBeOpen;
  if (changing && user.role === 'Doctor' && visit.doctor_id !== (await ownDoctorId(user))) throw new ForbiddenError('This is another doctor\'s patient.');
  if (mustBeOpen && visit.status !== 'Open') throw new ConflictError('This visit is completed. Use Amend to correct it.');
}

async function getOrFail(id, conn) {
  const v = await repo.findById(id, conn);
  if (!v) throw new NotFoundError('Visit not found.');
  return v;
}

module.exports = {
  async queue(user, date) {
    if (!['Doctor', 'Nurse'].includes(user.role)) throw new ForbiddenError();
    return repo.queue(date || nowLocal().date, await ownDoctorId(user));
  },

  // Opens (or returns) the visit for a checked-in appointment. The consultation fee goes on the bill once (BL-01).
  async open(req, appointmentId) {
    const own = await ownDoctorId(req.user);
    if (!['Doctor', 'Nurse'].includes(req.user.role)) throw new ForbiddenError();
    const visitId = await withTransaction(async (conn) => {
      const a = await appointmentRepo.findById(appointmentId, conn);
      if (!a) throw new NotFoundError('Appointment not found.');
      if (own && a.doctor_id !== own) throw new ForbiddenError('This is another doctor\'s patient.');
      const existing = await repo.findByAppointment(appointmentId, conn);
      if (existing) {
        if (own && a.status === 'CheckedIn') await appointmentRepo.setStatus(appointmentId, 'InConsultation', null, conn);
        return existing.visit_id;
      }
      if (!['CheckedIn', 'InConsultation'].includes(a.status)) throw new ConflictError('Check the patient in before opening the consultation.');
      if (a.appt_date !== nowLocal().date) throw new ConflictError('Only today\'s appointments can be opened.');
      const id = await repo.create({ patientId: a.patient_id, doctorId: a.doctor_id, appointmentId }, conn);
      if (own) await appointmentRepo.setStatus(appointmentId, 'InConsultation', null, conn);
      const [doc] = await query(`SELECT consultation_fee FROM doctors WHERE doctor_id = ?`, [a.doctor_id], conn);
      await billingService.addCharge(conn, {
        patientId: a.patient_id, visitId: id, itemType: 'Consultation', description: `Consultation, ${a.doctor_name}`,
        unitPrice: doc.consultation_fee, sourceTable: 'visits', sourceId: id, userId: req.user.id,
      });
      await auditService.log(req, { action: 'CREATE', tableName: 'visits', recordId: id, newValues: { appointment_id: appointmentId } }, conn);
      return id;
    });
    return visitId;
  },

  async get(user, id) {
    const v = await getOrFail(id);
    await access(user, v);
    v.vitals = await repo.vitals(id);
    v.prescriptions = await repo.prescriptions(id);
    v.labRequests = await labService.forVisit(id);
    v.documents = await repo.documents(id);
    v.amendments = v.status === 'Completed' ? await this.amendments(id) : [];
    return v;
  },

  async updateNotes(req, id, notes) {
    const v = await getOrFail(id);
    await access(req.user, v, { doctorOnly: true, mustBeOpen: true });
    await repo.updateNotes(id, notes);
    await auditService.log(req, { action: 'UPDATE', tableName: 'visits', recordId: id,
      oldValues: { symptoms: v.symptoms, diagnosis: v.diagnosis, treatment_notes: v.treatment_notes }, newValues: notes });
    return this.get(req.user, id);
  },

  async addVitals(req, id, vitals) {
    const v = await getOrFail(id);
    await access(req.user, v, { mustBeOpen: true });
    const vitalId = await repo.addVitals(id, vitals, req.user.id);
    await auditService.log(req, { action: 'CREATE', tableName: 'vital_signs', recordId: vitalId, newValues: vitals });
    return repo.vitals(id);
  },

  // MR-03, MR-04: the prescription goes to the pharmacy queue as Pending.
  async addPrescription(req, id, items) {
    const v = await getOrFail(id);
    await access(req.user, v, { doctorOnly: true, mustBeOpen: true });
    const ids = [...new Set(items.map((i) => i.medicineId))];
    if ((await medicineRepo.activeIds(ids)).length !== ids.length) throw new ValidationError('One of the medicines is not available.');
    await withTransaction(async (conn) => {
      const pid = await repo.createPrescription(id, v.doctor_id, conn);
      for (const i of items) await repo.addPrescriptionItem(pid, i, conn);
      await auditService.log(req, { action: 'CREATE', tableName: 'prescriptions', recordId: pid, newValues: { visit_id: id, items } }, conn);
    });
    return repo.prescriptions(id);
  },

  async deletePrescription(req, id, prescriptionId) {
    const v = await getOrFail(id);
    await access(req.user, v, { doctorOnly: true, mustBeOpen: true });
    const p = await repo.findPrescription(prescriptionId);
    if (!p || p.visit_id !== Number(id)) throw new NotFoundError('Prescription not found.');
    if (p.status !== 'Pending') throw new ConflictError('The pharmacy has already dispensed from this prescription.');
    await withTransaction(async (conn) => {
      await repo.deletePrescription(prescriptionId, conn);
      await auditService.log(req, { action: 'DELETE', tableName: 'prescriptions', recordId: prescriptionId, oldValues: { visit_id: id } }, conn);
    });
    return repo.prescriptions(id);
  },

  async requestLab(req, id, testIds) {
    const v = await getOrFail(id);
    await access(req.user, v, { doctorOnly: true, mustBeOpen: true });
    await withTransaction((conn) => labService.createRequest(req, conn, v, testIds));
    return labService.forVisit(id);
  },

  // A diagnosis is required before the visit is closed; the appointment completes with it (BR-12 locks the record).
  async complete(req, id) {
    const v = await getOrFail(id);
    await access(req.user, v, { doctorOnly: true, mustBeOpen: true });
    if (!v.diagnosis || !v.diagnosis.trim()) {
      throw new ValidationError('Enter and save a diagnosis before completing the visit.', [{ field: 'diagnosis', message: 'Diagnosis is required.' }]);
    }
    await withTransaction(async (conn) => {
      await repo.complete(id, conn);
      if (v.appointment_id) {
        const a = await appointmentRepo.findById(v.appointment_id, conn);
        if (['CheckedIn', 'InConsultation'].includes(a.status)) await appointmentRepo.setStatus(v.appointment_id, 'Completed', null, conn);
      }
      await auditService.log(req, { action: 'UPDATE', tableName: 'visits', recordId: id, oldValues: { status: 'Open' }, newValues: { status: 'Completed' } }, conn);
    });
    return this.get(req.user, id);
  },

  // MR-08: a completed visit is corrected only by an amendment, recorded with the old value and the reason.
  async amend(req, id, { field, value, reason }) {
    const v = await getOrFail(id);
    await access(req.user, v, { doctorOnly: true });
    if (v.status !== 'Completed') throw new ConflictError('The visit is still open: edit it directly.');
    const column = AMENDABLE[field];
    await repo.setField(id, column, value);
    await auditService.log(req, { action: 'UPDATE', tableName: 'visits', recordId: id,
      oldValues: { [column]: v[column] }, newValues: { [column]: value, amendment_reason: reason } });
    return this.get(req.user, id);
  },

  // Amendment history for the visit page, read from the audit log.
  amendments: (id) =>
    query(
      `SELECT DATE_FORMAT(a.created_at, '%Y-%m-%d %H:%i') AS at, u.full_name AS by_name, a.old_values, a.new_values
         FROM audit_logs a JOIN users u ON u.user_id = a.user_id
        WHERE a.table_name = 'visits' AND a.record_id = ? AND JSON_EXTRACT(a.new_values, '$.amendment_reason') IS NOT NULL
        ORDER BY a.audit_id DESC`,
      [String(id)]
    ),
};
