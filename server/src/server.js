// Entry point: check the database, create the first admin if needed, then listen.
const app = require('./app');
const { port } = require('./config/env');
const { pool } = require('./config/db');
const bootstrap = require('./bootstrap');

(async () => {
  try {
    await pool.query('SELECT 1');
    await bootstrap();
    app.listen(port, () => console.log(`HMS API running on http://localhost:${port}/api/v1`));
  } catch (err) {
    console.error('Could not start HMS API:', err.message);
    process.exit(1);
  }
})();
