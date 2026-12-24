// Turns every error into the standard JSON response (HMS-05 sections 4 and 8.1).
const { AppError } = require('../utils/errors');
const { nodeEnv } = require('../config/env');

// eslint-disable-next-line no-unused-vars
module.exports = (err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.status).json({ success: false, message: err.message, errors: err.errors });
  }
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ success: false, message: 'This record already exists.' });
  }
  if (err.code === 'ER_LOCK_DEADLOCK' || err.code === 'ER_LOCK_WAIT_TIMEOUT') {
    return res.status(409).json({ success: false, message: 'The system is busy with the same record. Please try again.' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Invalid JSON in request.' });
  }
  console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({
    success: false,
    message: 'Something went wrong. Please try again.',
    ...(nodeEnv === 'development' ? { detail: err.message } : {}),
  });
};
