// Role check from the permission matrix (HMS-03 section 3). Usage: authorize('Admin', 'Doctor')
const { ForbiddenError } = require('../utils/errors');

module.exports = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) return next(new ForbiddenError());
  next();
};
