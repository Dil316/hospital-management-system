// Loads settings from server/.env (see .env.example).
require('dotenv').config();

const required = ['DB_HOST', 'DB_USER', 'DB_NAME', 'JWT_SECRET'];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing setting ${key} in server/.env (copy .env.example to .env)`);
  }
}

// MySQL 8 signs users in with caching_sha2_password. After MySQL restarts, the first sign-in needs the
// server's RSA public key. Fetching it is safe only when the database is on this same machine (the
// connection never leaves it), so it is allowed for localhost only; a remote database must use TLS.
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];
const isLocalDb = LOCAL_HOSTS.includes(String(process.env.DB_HOST).toLowerCase());

module.exports = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  db: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
    allowPublicKeyRetrieval: isLocalDb,
  },
  jwtSecret: process.env.JWT_SECRET,
  sessionMinutes: Number(process.env.SESSION_MINUTES || 15),     // UM-10, NFR-07
  cookieSecure: process.env.COOKIE_SECURE === 'true',             // true when served over HTTPS
  adminPassword: process.env.ADMIN_PASSWORD || '',
  // Online demo only: Express also serves the built client. On a hospital server Nginx does this (HMS-05 section 8.4).
  serveClient: process.env.SERVE_CLIENT === 'true',
  // Which proxies may state the visitor's address: 'loopback' for Nginx on this machine, or a number of proxies.
  trustProxy: /^\d+$/.test(process.env.TRUST_PROXY || '') ? Number(process.env.TRUST_PROXY) : 'loopback',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  // Uploaded patient documents: outside any public folder (HMS-05 section 7).
  uploadDir: require('path').resolve(__dirname, '../..', process.env.UPLOAD_DIR || 'uploads'),
};
