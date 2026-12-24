// Staff management (SM-01 to SM-06, SM-08). Administrator only.
const repo = require('../repositories/staffRepository');
const auditService = require('./auditService');
const { NotFoundError, ConflictError, ValidationError } = require('../utils/errors');
const { nowLocal } = require('../utils/time');

async function find(id) {
  const e = await repo.findById(id);
  if (!e) throw new NotFoundError('Employee not found.');
  return e;
}

module.exports = {
  list: (f) => repo.list(f),
  async get(id) {
    const e = await find(id);
    e.attendance = await repo.attendanceOf(id);
    e.leaves = await repo.leaves({ employeeId: id });
    return e;
  },
  unlinkedUsers: (employeeId) => repo.unlinkedUsers(employeeId),
  async create(req, e) {
    const id = await repo.create(e);
    await auditService.log(req, { action: 'CREATE', tableName: 'employees', recordId: id, newValues: e });
    return this.get(id);
  },
  async update(req, id, e) {
    const old = await find(id);
    await repo.update(id, e);
    await auditService.log(req, { action: 'UPDATE', tableName: 'employees', recordId: id, oldValues: old, newValues: e });
    return this.get(id);
  },
  // SM-02: deactivate, never delete.
  async setActive(req, id, isActive) {
    const old = await find(id);
    await repo.setActive(id, isActive);
    await auditService.log(req, { action: 'UPDATE', tableName: 'employees', recordId: id, oldValues: { is_active: old.is_active }, newValues: { is_active: isActive } });
    return this.get(id);
  },

  attendanceDay: (date) => repo.attendanceDay(date),
  async saveAttendance(req, a) {
    const e = await find(a.employeeId);
    if (!e.is_active) throw new ConflictError('This employee is inactive.');
    if (a.date > nowLocal().date) throw new ValidationError('Attendance cannot be recorded for a future date.', [{ field: 'date', message: 'Future date.' }]);
    if (!a.timeIn && a.timeOut) throw new ValidationError('Enter the time in first.', [{ field: 'timeIn', message: 'Time in is required.' }]);
    if (a.timeIn && a.timeOut && a.timeOut <= a.timeIn) throw new ValidationError('Time out must be after time in.', [{ field: 'timeOut', message: 'Must be after time in.' }]);
    await repo.saveAttendance(a);
    await auditService.log(req, { action: 'UPDATE', tableName: 'attendance', recordId: a.employeeId, newValues: a });
    return repo.attendanceDay(a.date);
  },

  leaves: (f) => repo.leaves(f),
  async createLeave(req, l) {
    await find(l.employeeId);
    if (l.endDate < l.startDate) throw new ValidationError('The end date must be on or after the start date.', [{ field: 'endDate', message: 'Before start date.' }]);
    if (await repo.overlappingLeave(l.employeeId, l.startDate, l.endDate)) throw new ConflictError('This employee already has leave on some of these dates.');
    const id = await repo.createLeave(l);
    await auditService.log(req, { action: 'CREATE', tableName: 'leaves', recordId: id, newValues: l });
    return repo.leaves({});
  },
  // SM-06
  async decideLeave(req, id, status) {
    const l = await repo.findLeave(id);
    if (!l) throw new NotFoundError('Leave request not found.');
    if (l.status !== 'Pending') throw new ConflictError(`This leave is already ${l.status.toLowerCase()}.`);
    await repo.decideLeave(id, status, req.user.id);
    await auditService.log(req, { action: 'UPDATE', tableName: 'leaves', recordId: id, oldValues: { status: l.status }, newValues: { status } });
    return repo.leaves({});
  },
};
