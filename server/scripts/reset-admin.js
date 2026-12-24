// Sets a new password for an administrator who has forgotten it (run on the server machine only).
//   npm run reset-admin            -> resets "admin"
//   npm run reset-admin -- other   -> resets another administrator account
//   npm run reset-admin -- --show  -> shows the password while typing (only when no one can see the screen)
// The password is typed twice and never shown, checked against UM-06, stored as a bcrypt hash,
// the account is unlocked and reactivated, and the reset is written to the audit log.
const readline = require('readline');
const { pool, query } = require('../src/config/db');
const { hashPassword } = require('../src/services/authService');
const auditService = require('../src/services/auditService');
const { password: passwordRule } = require('../src/validators/userValidators');

const args = process.argv.slice(2);
const username = args.find((a) => !a.startsWith('--')) || 'admin';
const show = args.includes('--show');

// Typed lines are queued, so answers work whether typed or piped in. What is typed is not echoed.
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
let muted = false;
rl._writeToOutput = (s) => { if (!muted || show) rl.output.write(s); else if (s.includes('\n')) rl.output.write('\n'); };
const lines = [];
const waiting = [];
let ended = false;
rl.on('line', (l) => (waiting.length ? waiting.shift()(l) : lines.push(l)));
rl.on('close', () => { ended = true; while (waiting.length) waiting.shift()(null); });
function askHidden(question) {
  muted = false;
  process.stdout.write(question);
  muted = true;
  if (lines.length) return Promise.resolve(lines.shift());
  if (ended) return Promise.resolve(null);
  return new Promise((resolve) => waiting.push((l) => { muted = false; resolve(l); }));
}

(async () => {
  try {
    const [user] = await query(
      `SELECT u.user_id, u.full_name FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.username = ? AND r.role_name = 'Admin'`,
      [username]
    );
    if (!user) throw new Error(`No administrator account called "${username}" was found.`);

    console.log(`Resetting the password for ${user.full_name} (${username}).`);
    if (!show) console.log('Nothing appears on screen while you type the password. Type it and press Enter.');
    const first = await askHidden('New password (8+ characters, letters and numbers): ');
    const check = passwordRule.safeParse(first);
    if (!check.success) throw new Error(first === null ? 'No password was entered.' : check.error.issues[0].message);
    const second = await askHidden('Type it again: ');
    if (first !== second) throw new Error('The two passwords do not match. Nothing was changed.');

    await query(
      `UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL, is_active = 1 WHERE user_id = ?`,
      [await hashPassword(first), user.user_id]
    );
    await auditService.log({ ip: 'server console' }, {
      action: 'UPDATE', tableName: 'users', recordId: user.user_id, userId: user.user_id,
      newValues: { password_reset: 'reset-admin script on the server', unlocked: true },
    });
    console.log(`Done. Log in as "${username}" with the new password.`);
  } catch (err) {
    console.error(`Could not reset the password: ${err.message}`);
    process.exitCode = 1;
  } finally {
    rl.close();
    await pool.end();
  }
})();
