// Login, lockout and password rules (UM-01 to UM-06).
const bcrypt = require('bcryptjs');
const userRepository = require('../repositories/userRepository');
const auditService = require('./auditService');
const { UnauthorizedError, ValidationError } = require('../utils/errors');

const MAX_ATTEMPTS = 5;      // UM-03
const LOCK_MINUTES = 15;     // UM-03
const BCRYPT_COST = 10;      // NFR-04
const WRONG_LOGIN = 'Username or password is incorrect.';

const toSqlDate = (d) => {
  // Local wall-clock time, matching the pool's +05:30 setting.
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

async function login(req, username, password) {
  const user = await userRepository.findByUsername(username);
  if (!user || !user.is_active) {
    await auditService.log(req, { action: 'LOGIN_FAILED', tableName: 'users', newValues: { username } });
    throw new UnauthorizedError(WRONG_LOGIN);
  }

  if (user.locked_until && new Date(user.locked_until.replace(' ', 'T')) > new Date()) {
    throw new UnauthorizedError('Too many attempts. Try again in 15 minutes.');
  }

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) {
    const attempts = user.failed_attempts + 1;
    const lockedUntil = attempts >= MAX_ATTEMPTS ? toSqlDate(new Date(Date.now() + LOCK_MINUTES * 60000)) : null;
    await userRepository.recordFailure(user.user_id, attempts >= MAX_ATTEMPTS ? 0 : attempts, lockedUntil);
    await auditService.log(req, { action: 'LOGIN_FAILED', tableName: 'users', recordId: user.user_id, userId: user.user_id });
    if (lockedUntil) throw new UnauthorizedError('Too many attempts. Try again in 15 minutes.');
    throw new UnauthorizedError(WRONG_LOGIN);
  }

  await userRepository.recordLogin(user.user_id);
  await auditService.log(req, { action: 'LOGIN', tableName: 'users', recordId: user.user_id, userId: user.user_id });
  return { user_id: user.user_id, full_name: user.full_name, role_name: user.role_name, username: user.username };
}

async function changePassword(req, currentPassword, newPassword) {
  const row = await userRepository.findHashById(req.user.id);
  if (!row || !(await bcrypt.compare(currentPassword, row.password_hash))) {
    throw new ValidationError('Current password is incorrect.', [{ field: 'currentPassword', message: 'Current password is incorrect.' }]);
  }
  await userRepository.setPassword(req.user.id, await hashPassword(newPassword));
  await auditService.log(req, { action: 'UPDATE', tableName: 'users', recordId: req.user.id, newValues: { passwordChanged: true } });
}

const hashPassword = (plain) => bcrypt.hash(plain, BCRYPT_COST);

module.exports = { login, changePassword, hashPassword };
