// Daily backup (HMS-05 section 8.5): the database and the uploaded patient documents.
//   npm run backup
// Keeps 7 daily backups and 4 weekly ones. The weekly backup is made on Sunday, or on the next run if Sunday was missed.
// Old backups are removed only after a new one has succeeded. Every run is written to backup.log in the backup folder.
const fs = require('fs');
const path = require('path');

const KEEP = { daily: 7, weekly: 4 };
const DAY = 24 * 60 * 60 * 1000;
let lib;

function log(message) {
  console.log(message);
  if (!lib) return;
  try {
    fs.mkdirSync(lib.backupDir, { recursive: true });
    fs.appendFileSync(path.join(lib.backupDir, 'backup.log'), `${lib.stamp()}  ${message}\n`);
  } catch { /* the message is already on screen */ }
}

function weeklyIsDue() {
  const [newest] = lib.listBackups('weekly');
  if (!newest) return true;
  const [y, m, d] = path.basename(newest).slice(4, 14).split('-').map(Number);
  const now = new Date();
  const age = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(y, m - 1, d)) / DAY);
  return age >= 7 || (now.getDay() === 0 && age > 0);
}

(async () => {
  try {
    lib = require('./backup-lib');
    const daily = await lib.makeBackup('daily');
    log(`OK  daily backup: ${daily}`);
    if (weeklyIsDue()) {
      const weekly = path.join(lib.backupDir, 'weekly', path.basename(daily));
      fs.cpSync(daily, `${weekly}.partial`, { recursive: true });
      fs.renameSync(`${weekly}.partial`, weekly);
      log(`OK  weekly backup: ${weekly}`);
    }
    for (const kind of Object.keys(KEEP)) {
      for (const old of lib.listBackups(kind).slice(KEEP[kind])) {
        fs.rmSync(old, { recursive: true, force: true });
        log(`OK  removed old ${kind} backup: ${path.basename(old)}`);
      }
    }
  } catch (err) {
    log(`FAILED  ${err.message}`);
    process.exitCode = 1;
  }
})();
