// Checks the request body (or query) against a zod schema before the controller runs (NFR-08).
const { ValidationError } = require('../utils/errors');

module.exports = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const errors = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(new ValidationError(errors[0].message, errors));
  }
  req[source] = result.data;
  next();
};
