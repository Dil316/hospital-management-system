// Restores a backup made by backup.js.
//   npm run restore-test   loads the newest backup into the separate hms_test database, checks it, and removes it.
//                          The real data is not touched. Run this every month.
//   npm run restore        replaces the real data with a backup you choose. Stop the HMS server first.
// Before replacing anything, the backup is checked in hms_test and a safety backup of the current data is made.
const fs = require('fs');
const net = require('net');
const path = require('path');
const readline = require('readline');
const lib = require('./backup-lib');
const { port } = require('../src/config/env');

const TEST_DB = 'hms_test';
const testOnly = process.argv.includes('--test');

const serverRunning = () => new Promise((resolve) => {
  const s = net.connect({ host: 'localhost', port });
  s.on('connect', () => { s.destroy(); resolve(true); });
  s.on('error', () => resolve(false));
});

const describe = (dir) => `${path.basename(path.dirname(dir))}  ${path.basename(dir).slice(4).replace(/_(\d\d)(\d\d)\d\d$/, '  $1:$2')}`;

(async () => {
  let rl;
  try {
    if (lib.db.database === TEST_DB) throw new Error('DB_NAME in server/.env is hms_test. It must be the real database.');
    const backups = ['daily', 'weekly', 'before-restore'].flatMap(lib.listBackups);
    if (!backups.length) throw new Error(`There are no backups in ${lib.backupDir}.`);

    if (testOnly) {
      const newest = backups.reduce((a, b) => (path.basename(b) > path.basename(a) ? b : a));
      console.log(`Testing backup: ${newest}`);
      const m = await lib.checkBackup(newest, TEST_DB);
      const rows = Object.values(m.rows).reduce((n, [low]) => n + low, 0);
      console.log(`RESTORE TEST PASSED: ${Object.keys(m.rows).length} tables, ${rows} rows and ${m.documents} documents. The real data was not touched.`);
      return;
    }

    if (await serverRunning()) throw new Error(`The HMS server is running on port ${port}. Stop it first, then run this again.`);
    rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answers = rl[Symbol.asyncIterator]();
    const ask = async (q) => { process.stdout.write(q); const { value } = await answers.next(); return (value ?? '').trim(); };

    backups.forEach((b, i) => console.log(`  ${i + 1}.  ${describe(b)}`));
    const choice = backups[Number(await ask('Number of the backup to restore: ')) - 1];
    if (!choice) throw new Error('That is not a number in the list. Nothing was changed.');
    console.log(`\nALL current HMS data will be replaced with: ${describe(choice)}`);
    console.log('Anything entered after that time will no longer be in the system.');
    if (await ask('Type RESTORE to continue: ') !== 'RESTORE') throw new Error('Cancelled. Nothing was changed.');

    console.log('Checking the backup...');
    const manifest = await lib.checkBackup(choice, TEST_DB);
    let safety = null;
    try {
      safety = await lib.makeBackup('before-restore');
      console.log(`Safety backup of the current data: ${safety}`);
    } catch (err) {
      console.log(`The current data could not be backed up (${err.message}).`);
      if (await ask('Type CONTINUE to restore without a safety backup: ') !== 'CONTINUE') throw new Error('Cancelled. Nothing was changed.');
    }

    console.log('Restoring...');
    try {
      await lib.recreate(lib.db.database);
      await lib.load(path.join(choice, 'hms.sql.gz'), lib.db.database);
      await lib.compare(manifest, lib.db.database);
      // The current documents are set aside, not deleted.
      if (fs.existsSync(lib.uploadDir)) fs.renameSync(lib.uploadDir, `${lib.uploadDir}-before-${lib.stamp()}`);
      if (manifest.documents) fs.cpSync(path.join(choice, 'uploads'), lib.uploadDir, { recursive: true });
    } catch (err) {
      throw new Error(`${err.message}\nThe data may be incomplete. Run restore again${safety ? ` and choose before-restore ${path.basename(safety).slice(4)} to go back` : ''}.`);
    }
    console.log('RESTORE COMPLETE. Start the HMS server and check the latest patients and bills.');
  } catch (err) {
    console.error(`\nRestore did not finish: ${err.message}`);
    process.exitCode = 1;
  } finally {
    rl?.close();
    if (lib.db.database !== TEST_DB) await lib.drop(TEST_DB).catch(() => {});
  }
})();
