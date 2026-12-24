// Doctors, their login, weekly schedule and leave (DM-01 to DM-08).
const { query, withTransaction } = require('../config/db');
const repo = require('../repositories/doctorRepository');
const departmentRepo = require('../repositories/departmentRepository');
const userRepository = require('../repositories/userRepository');
const appointmentRepo = require('../repositories/appointmentRepository');
const auditService = require('./auditService');
const { hashPassword } = require('./authService');
const { NotFoundError, ConflictError, ValidationError } = require('../utils/errors');
const { nowLocal, toMinutes } = require('../utils/time');

async function getOrFail(id, conn) {
  const d = await repo.findById(id, conn);
  if (!d) throw new NotFoundError('Doctor not found.');
  return d;
}

async function checkDepartment(id) {
  const dep = await departmentRepo.findById(id);
  if (!dep || !dep.is_active) {
    throw new ValidationError('Choose an active department.', [{ field: 'departmentId', message: 'Choose an active department.' }]);
  }
}

module.exports = {
  list: (filters) => repo.list(filters),

  async get(id) {
    const doctor = await getOrFail(id);
    doctor.schedule = await repo.schedule(id);
    doctor.leaves = await repo.leaves(id, nowLocal().date);
    return doctor;
  },

  // Creates the doctor and their login in one transaction (one login per doctor).
  async create(req, data) {
    await checkDepartment(data.departmentId);
    if (await userRepository.findByUsername(data.username)) throw new ConflictError('This username is already taken.');
    const [role] = await query(`SELECT role_id FROM roles WHERE role_name = 'Doctor'`);
    const passwordHash = await hashPassword(data.password);

    const id = await withTransaction(async (conn) => {
      const userInsert = await query(
        `INSERT INTO users (username, password_hash, full_name, email, role_id) VALUES (?, ?, ?, ?, ?)`,
        [data.username, passwordHash, data.fullName, data.email || null, role.role_id],
        conn
      );
      const doctorId = await repo.create({ ...data, userId: userInsert.insertId }, conn);
      const created = await repo.findById(doctorId, conn);
      await auditService.log(req, { action: 'CREATE', tableName: 'doctors', recordId: doctorId, newValues: created }, conn);
      return doctorId;
    });
    return this.get(id);
  },

  async update(req, id, data) {
    const before = await getOrFail(id);
    await checkDepartment(data.departmentId);
    await withTransaction(async (conn) => {
      await repo.update(id, data, conn);
      await query(`UPDATE users SET full_name = ?, email = ? WHERE user_id = ?`, [data.fullName, data.email || null, before.user_id], conn);
      const after = await repo.findById(id, conn);
      await auditService.log(req, { action: 'UPDATE', tableName: 'doctors', recordId: id, oldValues: before, newValues: after }, conn);
    });
    return this.get(id);
  },

  // DM-08: a doctor who leaves is deactivated, never deleted; their login is closed too.
  async setStatus(req, id, isActive) {
    const before = await getOrFail(id);
    await withTransaction(async (conn) => {
      await repo.setActive(id, isActive, conn);
      await query(`UPDATE users SET is_active = ? WHERE user_id = ?`, [isActive, before.user_id], conn);
      await auditService.log(req, { action: 'UPDATE', tableName: 'doctors', recordId: id,
        oldValues: { is_active: before.is_active }, newValues: { is_active: isActive ? 1 : 0 } }, conn);
    });
    return this.get(id);
  },

  // DM-05: replaces the whole weekly schedule. Sessions on the same day must not overlap.
  async setSchedule(req, id, sessions) {
    await getOrFail(id);
    const byDay = {};
    for (const s of sessions) {
      if (toMinutes(s.endTime) <= toMinutes(s.startTime)) {
        throw new ValidationError('End time must be after start time.');
      }
      (byDay[s.dayOfWeek] ||= []).push(s);
    }
    for (const list of Object.values(byDay)) {
      list.sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
      for (let i = 1; i < list.length; i += 1) {
        if (toMinutes(list[i].startTime) < toMinutes(list[i - 1].endTime)) {
          throw new ValidationError('Two sessions on the same day overlap.');
        }
      }
    }
    const before = await repo.schedule(id);
    await withTransaction(async (conn) => {
      await repo.clearSchedule(id, conn);
      for (const s of sessions) await repo.addSchedule(id, s, conn);
      await auditService.log(req, { action: 'UPDATE', tableName: 'doctor_schedules', recordId: id,
        oldValues: { sessions: before }, newValues: { sessions } }, conn);
    });
    return repo.schedule(id);
  },

  // DM-06: leave blocks new bookings; existing ones are reported so reception can reschedule.
  async addLeave(req, id, data) {
    await getOrFail(id);
    if (data.leaveDate < nowLocal().date) throw new ValidationError('Leave date cannot be in the past.');
    const leaveId = await repo.addLeave(id, data);
    await auditService.log(req, { action: 'CREATE', tableName: 'doctor_leaves', recordId: leaveId, newValues: { doctor_id: id, ...data } });
    const affected = await appointmentRepo.countActiveOn(id, data.leaveDate);
    return { leaveId, affectedAppointments: affected };
  },

  async deleteLeave(req, id, leaveId) {
    const leave = await repo.findLeave(id, leaveId);
    if (!leave) throw new NotFoundError('Leave not found.');
    await repo.deleteLeave(leaveId);
    await auditService.log(req, { action: 'DELETE', tableName: 'doctor_leaves', recordId: leaveId, oldValues: leave });
  },

  findByUserId: (userId) => repo.findByUserId(userId),
  getOrFail,
};
