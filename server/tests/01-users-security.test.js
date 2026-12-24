// HMS-08 module 1: login, users and roles, audit log, security (UM, NFR-04 to NFR-09).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { startApi, stopApi, client, loggedIn } = require('./helpers');

let db;
let admin;
const ROLES = {};
before(async () => {
  db = await startApi();
  admin = await loggedIn('admin', 'Admin1234');
  for (const [k, u] of Object.entries({ rec: 'reception1', nurse: 'nurse1', lab: 'lab1', pharm: 'pharm1', acc: 'acc1', doc: 'dr.perera' })) ROLES[k] = await loggedIn(u);
});
after(() => stopApi(db));

describe('Login and session', () => {
  it('TC-UM-01 logs in with username and password; the token is an httpOnly, SameSite=Strict cookie [UM-01]', async () => {
    const c = client();
    const r = await c.login('reception1');
    assert.equal(r.status, 200);
    assert.equal(r.data.role, 'Receptionist');
    assert.match(r.setCookie, /hms_token=/);
    assert.match(r.setCookie, /HttpOnly/i);
    assert.match(r.setCookie, /SameSite=Strict/i);
    assert.equal((await c.get('/auth/me')).status, 200);
  });

  it('TC-UM-02 rejects a wrong password and an unknown user with the same message [UM-01]', async () => {
    const c = client();
    const a = await c.login('reception1', 'Wrong1234');
    const b = await c.login('nobody', 'Wrong1234');
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.message, b.message);
  });

  it('TC-UM-03 logout ends the session [UM-02]', async () => {
    const c = await loggedIn('nurse1');
    const r = await c.post('/auth/logout');
    assert.equal(r.status, 200);
    assert.equal((await c.get('/auth/me')).status, 401);
  });

  it('TC-UM-04 locks the account for 15 minutes after 5 wrong passwords [UM-03, Should]', async () => {
    await admin.post('/users', { username: 'locktest', password: 'Lock1234', fullName: 'Lock Test', roleId: 4 });
    const c = client();
    for (let i = 0; i < 5; i += 1) await c.login('locktest', 'Wrong1234');
    const r = await c.login('locktest', 'Lock1234');
    assert.equal(r.status, 401);
    assert.match(r.message, /15 minutes/);
  });

  it('TC-UM-05 a session expires after 15 minutes without activity [UM-10, NFR-07]', async () => {
    const c = client();
    const r = await c.login('lab1');
    assert.match(r.setCookie, /Max-Age=900/);
    const expired = jwt.sign({ id: 2, role: 'Receptionist', name: 'x', exp: Math.floor(Date.now() / 1000) - 1 }, process.env.JWT_SECRET);
    const res = await c.raw('/auth/me', { headers: { Cookie: `hms_token=${expired}` } });
    assert.equal(res.status, 401);
  });

  it('TC-UM-06 a forged token (wrong secret) is refused [NFR-06]', async () => {
    const forged = jwt.sign({ id: 1, role: 'Admin', name: 'x' }, 'not-the-secret');
    const res = await client().raw('/users', { headers: { Cookie: `hms_token=${forged}` } });
    assert.equal(res.status, 401);
  });
});

describe('Passwords and users', () => {
  it('TC-UM-07 refuses passwords under 8 characters or without both letters and numbers [UM-06]', async () => {
    for (const pw of ['Ab12', 'abcdefgh', '12345678']) {
      const r = await admin.post('/users', { username: `pw${pw.length}${pw[0]}`, password: pw, fullName: 'Pw Test', roleId: 4 });
      assert.equal(r.status, 400, pw);
    }
  });

  it('TC-UM-08 a user changes their own password; the current one is checked [UM-04]', async () => {
    await admin.post('/users', { username: 'changeme', password: 'Start1234', fullName: 'Change Me', roleId: 4 });
    const c = await loggedIn('changeme', 'Start1234');
    assert.equal((await c.put('/auth/password', { currentPassword: 'Wrong1234', newPassword: 'Next12345' })).status, 400);
    assert.equal((await c.put('/auth/password', { currentPassword: 'Start1234', newPassword: 'short' })).status, 400);
    assert.equal((await c.put('/auth/password', { currentPassword: 'Start1234', newPassword: 'Next12345' })).status, 200);
    assert.equal((await client().login('changeme', 'Next12345')).status, 200);
  });

  it('TC-UM-09 only the administrator resets another user\'s password [UM-05]', async () => {
    const list = await admin.get('/users?search=changeme');
    const id = list.data[0].user_id;
    assert.equal((await ROLES.rec.put(`/users/${id}/reset-password`, { newPassword: 'Reset1234' })).status, 403);
    assert.equal((await admin.put(`/users/${id}/reset-password`, { newPassword: 'Reset1234' })).status, 200);
    assert.equal((await client().login('changeme', 'Reset1234')).status, 200);
  });

  it('TC-UM-10 the administrator creates, edits and deactivates a user; a deactivated user cannot log in [UM-07]', async () => {
    const r = await admin.post('/users', { username: 'temp.user', password: 'Temp1234', fullName: 'Temp User', roleId: 4 });
    assert.equal(r.status, 201);
    const id = r.data.user_id;
    assert.equal((await admin.post('/users', { username: 'temp.user', password: 'Temp1234', fullName: 'Again', roleId: 4 })).status, 409);
    const e = await admin.put(`/users/${id}`, { fullName: 'Temp User Edited', roleId: 4 });
    assert.equal(e.status, 200);
    assert.equal(e.data.full_name, 'Temp User Edited');
    const live = await loggedIn('temp.user', 'Temp1234');
    assert.equal((await admin.patch(`/users/${id}/status`, { isActive: false })).status, 200);
    assert.equal((await live.get('/auth/me')).status, 401, 'an open session ends at once');
    assert.equal((await client().login('temp.user', 'Temp1234')).status, 401);
  });

  it('TC-UM-11 every user has exactly one of the 7 roles [UM-08]', async () => {
    const roles = await admin.get('/users/roles');
    assert.deepEqual(roles.data.map((x) => x.role_name).sort(), ['Accountant', 'Admin', 'Doctor', 'LabStaff', 'Nurse', 'Pharmacist', 'Receptionist']);
    assert.equal((await admin.post('/users', { username: 'norole', password: 'Role1234', fullName: 'No Role', roleId: 99 })).status, 400);
    const [{ n }] = (await db.query('SELECT COUNT(*) AS n FROM users WHERE role_id IS NULL'))[0];
    assert.equal(n, 0);
  });
});

describe('Access by role', () => {
  // [endpoint, roles that may call it]
  const MATRIX = [
    ['/users', ['admin']],
    ['/audit-logs', ['admin']],
    ['/staff/employees', ['admin']],
    ['/bills', ['admin', 'rec', 'acc']],
    ['/pharmacy/prescriptions', ['pharm']],
    ['/pharmacy/alerts', ['admin', 'pharm']],
    ['/lab-requests', ['admin', 'doc', 'nurse', 'lab']],
    ['/visits/queue', ['doc', 'nurse']],
    ['/wards', ['admin', 'doc', 'nurse', 'rec']],
    ['/reports/revenue?from=2026-12-01&to=2026-12-31', ['admin', 'acc']],
    ['/appointments?from=2026-12-01', ['admin', 'doc', 'nurse', 'rec']],
  ];

  it('TC-UM-12 every protected endpoint refuses a request with no login (401) [NFR-06]', async () => {
    const anon = client();
    for (const [url] of [...MATRIX, ['/patients'], ['/dashboard'], ['/doctors'], ['/departments']]) {
      assert.equal((await anon.get(url)).status, 401, url);
    }
  });

  it('TC-UM-13 each endpoint answers only the roles in the permission matrix (403 for the rest) [UM-09, NFR-06]', async () => {
    const all = { admin, ...ROLES };
    for (const [url, allowed] of MATRIX) {
      for (const [name, c] of Object.entries(all)) {
        const s = (await c.get(url)).status;
        if (allowed.includes(name)) assert.equal(s, 200, `${name} ${url}`);
        else assert.equal(s, 403, `${name} ${url}`);
      }
    }
  });
});

describe('Audit log', () => {
  it('TC-UM-14 logins, failed logins, logouts, creates and updates are recorded [UM-11]', async () => {
    const r = await admin.get('/audit-logs?limit=100');
    const actions = new Set(r.data.map((x) => x.action));
    for (const a of ['LOGIN', 'LOGIN_FAILED', 'LOGOUT', 'CREATE', 'UPDATE']) assert.ok(actions.has(a), a);
  });

  it('TC-UM-15 the audit log cannot be changed or deleted through the API [NFR-09]', async () => {
    assert.equal((await admin.put('/audit-logs/1', {})).status, 404);
    assert.equal((await admin.del('/audit-logs/1')).status, 404);
    assert.equal((await admin.patch('/audit-logs/1', {})).status, 404);
  });
});

describe('Security', () => {
  it('TC-SEC-01 passwords are stored as bcrypt hashes with cost 10 or more [NFR-04]', async () => {
    const [rows] = await db.query('SELECT password_hash FROM users');
    for (const { password_hash: h } of rows) {
      assert.match(h, /^\$2[aby]\$(\d\d)\$/);
      assert.ok(Number(h.slice(4, 6)) >= 10);
    }
  });

  it('TC-SEC-02 SQL injection text in a login or a search is treated as plain text [NFR-08]', async () => {
    assert.equal((await client().login("admin' OR '1'='1", "x' OR '1'='1")).status, 401);
    const r = await ROLES.rec.get(`/patients?search=${encodeURIComponent("' OR 1=1; DROP TABLE patients; --")}`);
    assert.equal(r.status, 200);
    assert.equal(r.data.length, 0);
    const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM patients');
    assert.ok(n >= 5);
  });

  it('TC-SEC-03 invalid input is refused with a 400 and a message per field [NFR-08]', async () => {
    const r = await ROLES.rec.post('/patients', { fullName: '', dateOfBirth: '2999-01-01', gender: 'X', phone: '123' });
    assert.equal(r.status, 400);
    assert.ok(Array.isArray(r.body.errors) && r.body.errors.length >= 1);
  });

  it('TC-SEC-04 security headers are sent on every response [NFR-08]', async () => {
    const r = await admin.get('/auth/me');
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(r.headers.get('content-security-policy'));
    assert.equal(r.headers.get('x-powered-by'), null);
  });

  it('TC-SEC-05 more than 10 login attempts a minute from one address are refused (429) [NFR-08]', async () => {
    const c = client('10.9.9.9');
    const codes = [];
    for (let i = 0; i < 11; i += 1) codes.push((await c.login('nobody', 'Wrong1234')).status);
    assert.equal(codes.at(-1), 429);
    assert.ok(codes.slice(0, 10).every((s) => s === 401));
  });
});
