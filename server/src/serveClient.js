// Serves the built client from Express, for the online demo (SERVE_CLIENT=true). See demo/Dockerfile.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');

const dist = path.join(__dirname, '..', '..', 'client', 'dist');
const page = path.join(dist, 'index.html');

// Same headers as the API, plus permission for the one small script written inside index.html (the theme).
function headers(app) {
  const hashes = [...fs.readFileSync(page, 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map((m) => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`);
  app.use(helmet({ contentSecurityPolicy: { directives: { scriptSrc: ["'self'", ...hashes] } } }));
  app.use((req, res, next) => { res.set('X-Robots-Tag', 'noindex'); next(); }); // keep the demo out of search engines
}

function pages(app) {
  app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(dist, { index: false }));
  // Every other address is a page of the React app, except unknown API addresses and files.
  app.get(/^\/(?!(api|assets)\/)/, (req, res) => res.set('Cache-Control', 'no-cache').sendFile(page));
}

module.exports = { headers, pages };
