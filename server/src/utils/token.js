// Login token in an httpOnly cookie (HMS-05 section 7). Refreshed on each request: 15 minutes idle ends the session.
const jwt = require('jsonwebtoken');
const { jwtSecret, sessionMinutes, cookieSecure } = require('../config/env');

const COOKIE_NAME = 'hms_token';

function issueToken(res, user) {
  const token = jwt.sign(
    { id: user.user_id, role: user.role_name, name: user.full_name },
    jwtSecret,
    { expiresIn: `${sessionMinutes}m` }
  );
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: cookieSecure,
    sameSite: 'strict',
    maxAge: sessionMinutes * 60 * 1000,
  });
}

function clearToken(res) {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, secure: cookieSecure, sameSite: 'strict' });
}

module.exports = { COOKIE_NAME, issueToken, clearToken };
