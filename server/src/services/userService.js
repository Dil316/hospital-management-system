// User accounts managed by the Administrator (UM-05, UM-07, UM-08).
const userRepository = require('../repositories/userRepository');
const auditService = require('./auditService');
const { hashPassword } = require('./authService');
const { NotFoundError, ValidationError, ConflictError } = require('../utils/errors');

async function getOrFail(id) {
  const user = await userRepository.findById(id);
  if (!user) throw new NotFoundError('User not found.');
  return user;
}

async function checkRole(roleId) {
  const role = await userRepository.roleById(roleId);
  if (!role) throw new ValidationError('Choose a valid role.', [{ field: 'roleId', message: 'Choose a valid role.' }]);
}

module.exports = {
  list: (filters) => userRepository.list(filters),
  roles: () => userRepository.roles(),
  get: getOrFail,

  async create(req, data) {
    await checkRole(data.roleId);
    if (await userRepository.findByUsername(data.username)) throw new ConflictError('This username is already taken.');
    const id = await userRepository.create({ ...data, passwordHash: await hashPassword(data.password) });
    const created = await getOrFail(id);
    await auditService.log(req, { action: 'CREATE', tableName: 'users', recordId: id, newValues: created });
    return created;
  },

  async update(req, id, data) {
    const before = await getOrFail(id);
    await checkRole(data.roleId);
    if (before.role_name === 'Admin' && Number(data.roleId) !== before.role_id && (await userRepository.countAdmins()) <= 1) {
      throw new ConflictError('The last active administrator cannot change role.');
    }
    await userRepository.update(id, data);
    const after = await getOrFail(id);
    await auditService.log(req, { action: 'UPDATE', tableName: 'users', recordId: id, oldValues: before, newValues: after });
    return after;
  },

  async setStatus(req, id, isActive) {
    const before = await getOrFail(id);
    if (Number(id) === req.user.id && !isActive) throw new ConflictError('You cannot deactivate your own account.');
    if (before.role_name === 'Admin' && !isActive && (await userRepository.countAdmins()) <= 1) {
      throw new ConflictError('The last active administrator cannot be deactivated.');
    }
    await userRepository.setActive(id, isActive);
    const after = await getOrFail(id);
    await auditService.log(req, { action: 'UPDATE', tableName: 'users', recordId: id, oldValues: { is_active: before.is_active }, newValues: { is_active: after.is_active } });
    return after;
  },

  async resetPassword(req, id, newPassword) {
    await getOrFail(id);
    await userRepository.setPassword(id, await hashPassword(newPassword));
    await auditService.log(req, { action: 'UPDATE', tableName: 'users', recordId: id, newValues: { passwordReset: true } });
  },
};
