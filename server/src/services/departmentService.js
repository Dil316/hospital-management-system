// Departments (DM-04). Admin only.
const repo = require('../repositories/departmentRepository');
const auditService = require('./auditService');
const { NotFoundError, ConflictError } = require('../utils/errors');

async function getOrFail(id) {
  const d = await repo.findById(id);
  if (!d) throw new NotFoundError('Department not found.');
  return d;
}

module.exports = {
  list: (opts) => repo.list(opts),

  async create(req, data) {
    const id = await repo.create(data);
    const created = await getOrFail(id);
    await auditService.log(req, { action: 'CREATE', tableName: 'departments', recordId: id, newValues: created });
    return created;
  },

  async update(req, id, data) {
    const before = await getOrFail(id);
    if (before.is_active && !data.isActive) {
      const list = await repo.list();
      const row = list.find((d) => d.department_id === Number(id));
      if (row && row.doctor_count > 0) {
        throw new ConflictError('Move or deactivate this department\'s doctors first.');
      }
    }
    await repo.update(id, data);
    const after = await getOrFail(id);
    await auditService.log(req, { action: 'UPDATE', tableName: 'departments', recordId: id, oldValues: before, newValues: after });
    return after;
  },
};
