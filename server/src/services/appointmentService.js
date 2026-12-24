// Appointments: free slots, booking, walk-ins, status, rescheduling, queues (AP-01 to AP-11).
const { withTransaction } = require('../config/db');
const repo = require('../repositories/appointmentRepository');
const doctorRepo = require('../repositories/doctorRepository');
const patientRepo = require('../repositories/patientRepository');
const auditService = require('./auditService');
const { NotFoundError, ConflictError, ForbiddenError, ValidationError } = require('../utils/errors');
const { nowLocal, dayOfWeek, toMinutes, fromMinutes, addDays } = require('../utils/time');

const SLOT_TAKEN = 'This slot was just booked. Please choose another time.';

// Allowed status changes (HMS-05 section 6) and who may make them.
const TRANSITIONS = {
  Booked: ['CheckedIn', 'Cancelled', 'NoShow'],
  CheckedIn: ['InConsultation', 'Cancelled'],
  InConsultation: ['Completed'],
  Completed: [],
  Cancelled: [],
  NoShow: [],
};
const WHO = {
  CheckedIn: ['Admin', 'Receptionist', 'Nurse'],
  Cancelled: ['Admin', 'Receptionist'],
  NoShow: ['Admin', 'Receptionist'],
  InConsultation: ['Doctor'],
  Completed: ['Doctor'],
};

// Every slot of the doctor's day, marked free / booked / past (AP-02, BR-04).
async function slotsFor(doctorId, date, conn) {
  const doctor = await doctorRepo.findById(doctorId, conn);
  if (!doctor) throw new NotFoundError('Doctor not found.');
  const result = { date, doctorId: Number(doctorId), doctorName: doctor.full_name, onLeave: false, slots: [] };
  if (!doctor.is_active) return { ...result, unavailable: 'This doctor is no longer active.' };
  if (await doctorRepo.isOnLeave(doctorId, date, conn)) return { ...result, onLeave: true };

  const sessions = (await doctorRepo.schedule(doctorId, conn)).filter((s) => s.day_of_week === dayOfWeek(date));
  const taken = new Set(await repo.takenSlots(doctorId, date, conn));
  const now = nowLocal();
  for (const s of sessions) {
    for (let m = toMinutes(s.start_time); m + s.slot_minutes <= toMinutes(s.end_time); m += s.slot_minutes) {
      const time = fromMinutes(m);
      let status = 'free';
      if (taken.has(time)) status = 'booked';
      else if (date < now.date || (date === now.date && time <= now.time)) status = 'past';
      result.slots.push({ time, status });
    }
  }
  return result;
}

async function getOrFail(id, conn) {
  const a = await repo.findById(id, conn);
  if (!a) throw new NotFoundError('Appointment not found.');
  return a;
}

async function checkPatient(patientId) {
  const p = await patientRepo.findById(patientId);
  if (!p || !p.is_active) throw new ValidationError('Choose an active patient.', [{ field: 'patientId', message: 'Choose an active patient.' }]);
}

// Doctors only see and act on their own appointments (HMS-03 section 3).
async function ownDoctorId(user) {
  if (user.role !== 'Doctor') return null;
  const d = await doctorRepo.findByUserId(user.id);
  if (!d) throw new ForbiddenError('No doctor profile is linked to this login.');
  return d.doctor_id;
}

// Takes a free slot inside a transaction; the unique index is the final guard (BR-03).
async function takeSlot(conn, doctorId, date, slotTime) {
  const day = await slotsFor(doctorId, date, conn);
  if (day.onLeave) throw new ConflictError('The doctor is on leave that day.');
  const index = day.slots.findIndex((s) => s.time === slotTime);
  if (index === -1) throw new ValidationError('This time is not in the doctor\'s schedule.');
  if (day.slots[index].status === 'past') throw new ValidationError('This time has already passed.');
  if (day.slots[index].status === 'booked') throw new ConflictError(SLOT_TAKEN);
  return index + 1; // queue number = position in the day (AP-07)
}

const duplicateToConflict = (err) => {
  if (err.code === 'ER_DUP_ENTRY') throw new ConflictError(SLOT_TAKEN);
  throw err;
};

module.exports = {
  slots: (doctorId, date) => slotsFor(doctorId, date),

  async book(req, { patientId, doctorId, date, slotTime }) {
    await checkPatient(patientId);
    const id = await withTransaction(async (conn) => {
      const queueNo = await takeSlot(conn, doctorId, date, slotTime);
      const newId = await repo.create({ patientId, doctorId, date, slotTime, queueNo, isWalkIn: false, bookedBy: req.user.id }, conn);
      await auditService.log(req, { action: 'CREATE', tableName: 'appointments', recordId: newId,
        newValues: { patientId, doctorId, date, slotTime, queueNo } }, conn);
      return newId;
    }).catch(duplicateToConflict);
    return getOrFail(id);
  },

  // AP-09: walk-in takes the next free slot today.
  async walkIn(req, { patientId, doctorId }) {
    await checkPatient(patientId);
    const { date } = nowLocal();
    const id = await withTransaction(async (conn) => {
      const day = await slotsFor(doctorId, date, conn);
      if (day.onLeave) throw new ConflictError('The doctor is on leave today.');
      const index = day.slots.findIndex((s) => s.status === 'free');
      if (index === -1) throw new ConflictError('No free slots left today for this doctor.');
      const slotTime = day.slots[index].time;
      const newId = await repo.create({ patientId, doctorId, date, slotTime, queueNo: index + 1, isWalkIn: true, bookedBy: req.user.id }, conn);
      await auditService.log(req, { action: 'CREATE', tableName: 'appointments', recordId: newId,
        newValues: { patientId, doctorId, date, slotTime, walkIn: true } }, conn);
      return newId;
    }).catch(duplicateToConflict);
    return getOrFail(id);
  },

  async list(user, filters) {
    const own = await ownDoctorId(user);
    return repo.list({ ...filters, doctorId: own || filters.doctorId });
  },

  async week(user, { from, departmentId, doctorId }) {
    const own = await ownDoctorId(user);
    const to = addDays(from, 6);
    let rows = await repo.weekSummary(from, to, departmentId);
    if (own || doctorId) rows = rows.filter((r) => r.doctor_id === Number(own || doctorId));
    return { from, to, rows };
  },

  async get(user, id) {
    const a = await getOrFail(id);
    const own = await ownDoctorId(user);
    if (own && a.doctor_id !== own) throw new ForbiddenError();
    return a;
  },

  async changeStatus(req, id, status, reason) {
    const a = await getOrFail(id);
    if (!TRANSITIONS[a.status].includes(status)) {
      throw new ConflictError(`An appointment that is ${a.status} cannot become ${status}.`);
    }
    if (!WHO[status].includes(req.user.role)) throw new ForbiddenError();
    if (req.user.role === 'Doctor' && a.doctor_id !== (await ownDoctorId(req.user))) throw new ForbiddenError();
    if (status === 'Cancelled' && !reason) {
      throw new ValidationError('Give a reason for cancelling.', [{ field: 'reason', message: 'Give a reason for cancelling.' }]);
    }
    if (status === 'CheckedIn' && a.appt_date !== nowLocal().date) {
      throw new ConflictError('Only today\'s appointments can be checked in.');
    }
    await repo.setStatus(id, status, status === 'Cancelled' ? reason : a.cancel_reason);
    await auditService.log(req, { action: status === 'Cancelled' ? 'CANCEL' : 'UPDATE', tableName: 'appointments', recordId: id,
      oldValues: { status: a.status }, newValues: { status, reason } });
    return getOrFail(id);
  },

  // AP-05: only a Booked appointment moves; it stays with the same doctor.
  async reschedule(req, id, { date, slotTime }) {
    const a = await getOrFail(id);
    if (a.status !== 'Booked') throw new ConflictError('Only a booked appointment can be rescheduled.');
    await withTransaction(async (conn) => {
      const queueNo = await takeSlot(conn, a.doctor_id, date, slotTime);
      await repo.move(id, { date, slotTime, queueNo }, conn);
      await auditService.log(req, { action: 'UPDATE', tableName: 'appointments', recordId: id,
        oldValues: { date: a.appt_date, slotTime: a.slot_time }, newValues: { date, slotTime } }, conn);
    }).catch(duplicateToConflict);
    return getOrFail(id);
  },
};
