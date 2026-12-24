// Inpatients: wards and beds, admission, bed charges and discharge (IP-01 to IP-10, BL-11).
const { withTransaction } = require('../config/db');
const repo = require('../repositories/wardRepository');
const billingRepo = require('../repositories/billingRepository');
const patientRepo = require('../repositories/patientRepository');
const doctorRepo = require('../repositories/doctorRepository');
const auditService = require('./auditService');
const billingService = require('./billingService');
const { NotFoundError, ConflictError, ValidationError, ForbiddenError } = require('../utils/errors');

const CLINICAL = ['Doctor', 'Nurse', 'Admin'];

function hideClinical(a, user) {
  if (!CLINICAL.includes(user.role)) { a.discharge_summary = undefined; a.follow_up = undefined; }
  return a;
}

// IP-08: days stayed x daily bed rate. Days = calendar days between admission and today (or discharge), at least 1.
// Lines on an open bill are updated; once a bill is invoiced, any later days go on a new line (a new bill).
async function syncBedCharges(conn, a, userId) {
  const lines = await repo.bedCharges(a.admission_id, conn);
  const charged = lines.reduce((s, l) => s + Number(l.quantity), 0);
  const missing = Number(a.days) - charged;
  if (missing <= 0) return 0;
  const open = lines.filter((l) => !l.invoice_no).pop();
  if (open) {
    await repo.setItemQuantity(open.bill_item_id, Number(open.quantity) + missing, conn);
    await billingRepo.recalc(open.bill_id, conn);
  } else {
    await billingService.addCharge(conn, {
      patientId: a.patient_id, admissionId: a.admission_id, itemType: 'Admission',
      description: `Bed ${a.bed_no}, ${a.ward_name} (per day)`, quantity: missing, unitPrice: a.daily_rate,
      sourceTable: lines.length ? null : 'admissions', sourceId: lines.length ? null : a.admission_id, userId,
    });
  }
  return missing;
}

async function getAdmission(id, conn) {
  const a = await repo.findAdmission(id, conn);
  if (!a) throw new NotFoundError('Admission not found.');
  return a;
}

module.exports = {
  wards: (includeInactive) => repo.wards(includeInactive),
  async ward(id) {
    const w = await repo.findWard(id);
    if (!w) throw new NotFoundError('Ward not found.');
    w.beds = await repo.beds(id);
    return w;
  },
  async createWard(req, w) {
    const id = await repo.createWard(w);
    await auditService.log(req, { action: 'CREATE', tableName: 'wards', recordId: id, newValues: w });
    return this.ward(id);
  },
  async updateWard(req, id, w) {
    const old = await repo.findWard(id);
    if (!old) throw new NotFoundError('Ward not found.');
    if (!w.isActive && old.is_active) {
      const beds = await repo.beds(id);
      if (beds.some((b) => b.status === 'Occupied')) throw new ConflictError('Patients are still admitted to this ward. Discharge or move them first.');
    }
    await repo.updateWard(id, w);
    await auditService.log(req, { action: 'UPDATE', tableName: 'wards', recordId: id, oldValues: old, newValues: w });
    return this.ward(id);
  },
  async addBed(req, wardId, bedNo) {
    if (!(await repo.findWard(wardId))) throw new NotFoundError('Ward not found.');
    const id = await repo.addBed(wardId, bedNo);
    await auditService.log(req, { action: 'CREATE', tableName: 'beds', recordId: id, newValues: { ward_id: wardId, bed_no: bedNo } });
    return this.ward(wardId);
  },
  // Admin takes a bed out of use for maintenance or brings it back. An occupied bed cannot change here.
  async setBedStatus(req, id, status) {
    const wardId = await withTransaction(async (conn) => {
      const b = await repo.findBed(id, conn);
      if (!b) throw new NotFoundError('Bed not found.');
      if (b.status === 'Occupied') throw new ConflictError('This bed is occupied. Discharge the patient first.');
      await repo.setBedStatus(id, status, conn);
      await auditService.log(req, { action: 'UPDATE', tableName: 'beds', recordId: id, oldValues: { status: b.status }, newValues: { status } }, conn);
      return b.ward_id;
    });
    return this.ward(wardId);
  },
  availableBeds: () => repo.availableBeds(),

  async admissions(user, filters) {
    const r = await repo.admissions(filters);
    r.rows.forEach((a) => hideClinical(a, user));
    return r;
  },
  async admission(user, id) {
    const a = await getAdmission(id);
    a.bills = await repo.admissionBills(id);
    a.charged_days = (await repo.bedCharges(id)).reduce((s, l) => s + Number(l.quantity), 0);
    a.balance = a.bills.filter((b) => b.status !== 'Cancelled').reduce((s, b) => s + Number(b.balance), 0);
    return hideClinical(a, user);
  },

  // IP-02, IP-04: the bed is locked, must be available, and the unique index on occupied_bed is the final guard.
  async admit(req, { patientId, doctorId, bedId, reason, admittedAt }) {
    const id = await withTransaction(async (conn) => {
      const p = await patientRepo.findById(patientId);
      if (!p || !p.is_active) throw new ValidationError('Choose an active patient.', [{ field: 'patientId', message: 'Choose a patient.' }]);
      const d = await doctorRepo.findById(doctorId);
      if (!d || !d.is_active) throw new ValidationError('Choose an active doctor.', [{ field: 'doctorId', message: 'Choose a doctor.' }]);
      if (await repo.currentAdmissionOf(patientId, conn)) throw new ConflictError(`${p.full_name} is already admitted.`);
      const bed = await repo.findBed(bedId, conn);
      if (!bed || !bed.ward_active) throw new ValidationError('Choose a bed.', [{ field: 'bedId', message: 'Choose a bed.' }]);
      if (bed.status !== 'Available') throw new ConflictError(`Bed ${bed.bed_no} in ${bed.ward_name} is ${bed.status === 'Occupied' ? 'already occupied' : 'under maintenance'}. Choose another bed.`);
      const admissionId = await repo.createAdmission({ patientId, doctorId, bedId, reason, admittedAt }, conn);
      await repo.setBedStatus(bedId, 'Occupied', conn);
      await auditService.log(req, { action: 'CREATE', tableName: 'admissions', recordId: admissionId,
        newValues: { patient_id: patientId, doctor_id: doctorId, bed_id: bedId, admitted_at: admittedAt } }, conn);
      return admissionId;
    });
    return this.admission(req.user, id);
  },

  // Brings the bed charge on the bill up to today, so it can be paid before discharge.
  async updateCharges(req, id) {
    await withTransaction(async (conn) => {
      const a = await getAdmission(id, conn);
      if (a.status !== 'Admitted') throw new ConflictError('This patient is already discharged.');
      const added = await syncBedCharges(conn, a, req.user.id);
      if (added) await auditService.log(req, { action: 'UPDATE', tableName: 'admissions', recordId: id, newValues: { bed_days_charged: added } }, conn);
    });
    return this.admission(req.user, id);
  },

  // IP-07, IP-08, BL-11. Charges are brought up to date first and kept even if discharge is then blocked,
  // so the accountant sees the full amount. An administrator may discharge with a balance (override), which is audited.
  async discharge(req, id, { summary, followUp, override }) {
    if (override && req.user.role !== 'Admin') throw new ForbiddenError('Only an administrator can discharge with an unpaid bill.');
    await withTransaction(async (conn) => {
      const a = await getAdmission(id, conn);
      if (a.status !== 'Admitted') throw new ConflictError('This patient is already discharged.');
      await syncBedCharges(conn, a, req.user.id);
    });
    await withTransaction(async (conn) => {
      const a = await getAdmission(id, conn);
      if (a.status !== 'Admitted') throw new ConflictError('This patient is already discharged.');
      const balance = (await repo.admissionBills(id, conn)).filter((b) => b.status !== 'Cancelled').reduce((s, b) => s + Number(b.balance), 0);
      if (balance > 0 && !override) {
        throw new ConflictError(`LKR ${balance.toFixed(2)} is unpaid on this admission's bill. Bed charges are on the bill now; take payment in Billing first${req.user.role === 'Admin' ? ', or tick the override' : ', or ask an administrator to override'}.`);
      }
      await repo.discharge(id, { summary, followUp }, conn);
      await repo.setBedStatus(a.bed_id, 'Available', conn);
      await auditService.log(req, { action: 'UPDATE', tableName: 'admissions', recordId: id, oldValues: { status: 'Admitted' },
        newValues: { status: 'Discharged', unpaid_balance: balance, ...(balance > 0 ? { discharge_override: true } : {}) } }, conn);
    });
    return this.admission(req.user, id);
  },
};
