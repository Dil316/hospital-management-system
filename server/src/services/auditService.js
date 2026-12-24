// Writes the audit trail (UM-11, NFR-09). There is no update or delete for audit logs anywhere.
const auditRepository = require('../repositories/auditRepository');

const HIDDEN = ['password', 'password_hash', 'passwordHash'];
const clean = (obj) => {
  if (!obj) return obj;
  const copy = { ...obj };
  HIDDEN.forEach((k) => delete copy[k]);
  return copy;
};

module.exports = {
  // req gives the acting user and IP; conn keeps the log inside the caller's transaction.
  log: (req, { action, tableName, recordId, oldValues, newValues, userId }, conn) =>
    auditRepository.insert(
      {
        userId: userId ?? req?.user?.id,
        action,
        tableName,
        recordId,
        oldValues: clean(oldValues),
        newValues: clean(newValues),
        ip: req?.ip,
      },
      conn
    ),

  list: (filters) => auditRepository.list(filters),
};
