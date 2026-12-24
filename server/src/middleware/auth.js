// Checks the login cookie on every protected request (UM-09, NFR-06).
const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../config/env');
const { COOKIE_NAME, issueToken } = require('../utils/token');
const { UnauthorizedError } = require('../utils/errors');
const { query } = require('../config/db');

module.exports = async function auth(req, res, next) {
  try {
    const token = req.cookies[COOKIE_NAME];
    if (!token) throw new UnauthorizedError();

    let payload;
    try {
      payload = jwt.verify(token, jwtSecret);
    } catch {
      throw new UnauthorizedError('Your session has ended. Please log in again.');
    }

    // Deactivated users lose access at once, even with a valid token.
    const rows = await query(
      `SELECT u.user_id, u.full_name, u.is_active, r.role_name
         FROM users u JOIN roles r ON r.role_id = u.role_id
        WHERE u.user_id = ?`,
      [payload.id]
    );
    const user = rows[0];
    if (!user || !user.is_active) throw new UnauthorizedError();

    req.user = { id: user.user_id, role: user.role_name, name: user.full_name };
    issueToken(res, user); // sliding 15-minute session (UM-10)
    next();
  } catch (err) {
    next(err);
  }
};
