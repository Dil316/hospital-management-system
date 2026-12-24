#!/bin/bash
# Starts MySQL, creates the sample data, then starts the API. If either program stops, the container stops.
set -euo pipefail
cd /hms/server
if [[ -z "${DEMO_PASSWORD:-}" ]]; then echo "Set DEMO_PASSWORD (8+ characters, letters and numbers)."; exit 1; fi

mysqld --defaults-file=/hms/demo/mysql.cnf &
export DB_HOST=127.0.0.1 DB_PORT=3306 DB_USER=hms DB_NAME=hms
DB_PASSWORD=$(node -p "require('crypto').randomBytes(24).toString('hex')")
JWT_SECRET=$(node -p "require('crypto').randomBytes(48).toString('hex')")
export DB_PASSWORD JWT_SECRET
# Set here, not in the host's settings: some hosts copy the development values from server/.env.example.
export NODE_ENV=production SERVE_CLIENT=true COOKIE_SECURE=true TRUST_PROXY=1 UPLOAD_DIR=uploads SESSION_MINUTES=15

node ../demo/prepare.js
unset DEMO_PASSWORD
node src/server.js &
wait -n
exit 1
