# Hospital Management System (HMS)

Individual project by Chathura Lakshan. React + Tailwind CSS, Node.js + Express, MySQL 8.
Design documents: HMS-01 to HMS-07 (see `docs/`).

## Status

| Increment | Modules | Status |
| --- | --- | --- |
| 1 Foundation | Login, roles, users, audit log, session timeout | Done (4 Dec 2026) |
| 2 Core patient flow | Departments, doctors (schedule, leave), patients (register, search, profile, documents, history), appointments (slots, booking, walk-in, check-in, cancel, reschedule, day/week view) | Done (7 Dec 2026) |
| 3 Clinical | Consultation queue, visits (vital signs, notes, prescriptions, lab requests, reports, complete, amend), laboratory (test catalogue, queue, sample IDs, results with abnormal flags, printable report), printable prescription; consultation and lab charges added to the bill | Done (8 Dec 2026) |
| 4 Pharmacy and billing | Medicine catalogue, stock batches (receive, adjust), dispensing (earliest expiry first, partial), low-stock and expiry alerts; bills (items, discount, invoice numbers, payments by cash/card/transfer, cancel), printable invoice and receipt | Done (9 Dec 2026) |
| 5 Management | Wards and beds, admissions, bed charges, discharge (blocked while the bill is unpaid, admin override); staff (employees, attendance, leave approval); six reports with print/PDF and CSV; live dashboard per role | Done (9 Dec 2026) |

## Requirements (Windows)

- Node.js 20 or 22 LTS: https://nodejs.org
- MySQL 8 Community Server (with MySQL Workbench)
- Git

## First-time setup

1. **Create the database.** In MySQL Workbench, open `database/schema.sql` and run it (lightning icon).
   Or in a terminal: `mysql -u root -p < database/schema.sql`
2. **Configure the server.**
   ```
   cd server
   copy .env.example .env
   ```
   Open `server\.env` and set `DB_PASSWORD` (your MySQL root password), a long random `JWT_SECRET`
   and an `ADMIN_PASSWORD` (8+ characters, letters and numbers).
   To make a random secret: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
3. **Install packages.**
   ```
   cd server
   npm install
   cd ..\client
   npm install
   ```

## Run (two terminals)

```
cd server
npm run dev
```
The first start creates the user `admin` with your `ADMIN_PASSWORD`. Then remove `ADMIN_PASSWORD` from `.env`.

```
cd client
npm run dev
```
Open http://localhost:5173 and log in as `admin`.

## Sample data (optional, for testing)

After the server has started once, run `database/seed.sql` in MySQL Workbench (File, Open SQL Script, lightning icon).
It adds 3 departments, 3 doctors with weekly schedules, 5 patients, 10 medicines, 6 lab tests and one login per role.
Every sample login uses the password `Test1234`:

| Username | Role |
| --- | --- |
| reception1 | Receptionist |
| nurse1 | Nurse |
| dr.perera, dr.fernando, dr.silva | Doctor |
| lab1 | Laboratory staff |
| pharm1 | Pharmacist |
| acc1 | Accountant |

To start again from empty: `DROP DATABASE hms;` then run `schema.sql`, start the server once, then `seed.sql`.

## Updating after a new increment

New packages may be added. After copying in a new increment, run `npm install` again in `server` and `client`.

## Project structure

```
client/   React + Tailwind (Vite). api/, components/, context/, pages/, routes/, config/menu.js
server/   Express API. config/, middleware/, routes/, controllers/, services/, repositories/, validators/
database/ schema.sql (31 tables), seed.sql
docs/     HMS-01 to HMS-09
```

## API (Increment 1)

| Method and path | Role | SRS |
| --- | --- | --- |
| POST /api/v1/auth/login, POST /auth/logout, GET /auth/me | All | UM-01, UM-02 |
| PUT /api/v1/auth/password | All | UM-04, UM-06 |
| GET/POST /api/v1/users, PUT /users/:id, PATCH /users/:id/status, PUT /users/:id/reset-password, GET /users/roles | Admin | UM-05, UM-07, UM-08 |
| GET /api/v1/audit-logs | Admin | UM-11, UM-12 |

## API (Increment 2)

| Method and path | Roles | SRS |
| --- | --- | --- |
| GET /departments; POST, PUT /departments/:id | All read; Admin writes | DM-04 |
| GET /doctors, /doctors/:id; POST, PUT /doctors/:id; PATCH /doctors/:id/status | Admin, Receptionist, Doctor, Nurse read; Admin writes | DM-01 to DM-03, DM-07, DM-08 |
| PUT /doctors/:id/schedule; POST, DELETE /doctors/:id/leaves | Admin | DM-05, DM-06 |
| GET /doctors/:id/slots?date= | Admin, Receptionist, Doctor, Nurse | AP-02 |
| GET /patients?search=; GET /patients/:id, /patients/:id/history | All roles | PM-05, PM-06 |
| POST, PUT /patients/:id; PATCH /patients/:id/status | Admin, Receptionist | PM-01 to PM-04, PM-10 |
| GET, POST /patients/:id/documents; GET /patients/:id/documents/:docId | Admin, Receptionist, Doctor, Nurse | PM-07, PM-08 |
| GET /appointments?from=&to=&doctorId=; GET /appointments/week?from= | Admin, Receptionist, Doctor (own), Nurse | AP-06, AP-08, AP-10 |
| POST /appointments; POST /appointments/walk-in; PUT /appointments/:id/reschedule | Admin, Receptionist | AP-01 to AP-05, AP-09 |
| PATCH /appointments/:id/status | By status: check-in (Admin, Receptionist, Nurse), start/complete (Doctor), cancel/no-show (Admin, Receptionist) | AP-04, AP-06 |

## API (Increment 3)

| Method and path | Roles | SRS |
| --- | --- | --- |
| GET /visits/queue?date= | Doctor (own), Nurse | MR-01 |
| POST /visits (appointmentId) | Doctor (own), Nurse; patient must be checked in | MR-02 |
| GET /visits/:id | Doctor, Nurse | MR-06, MR-10 |
| PUT /visits/:id/notes; POST /visits/:id/prescriptions; DELETE /visits/:id/prescriptions/:pid; POST /visits/:id/lab-requests; PATCH /visits/:id/complete | Treating doctor, open visit | MR-02 to MR-05, MR-08, LB-01 |
| POST /visits/:id/vitals | Doctor, Nurse, open visit | MR-01 |
| POST /visits/:id/amendments | Treating doctor, completed visit | MR-08 |
| GET /medicines?search= | Doctor, Pharmacist, Admin | MR-03 |
| GET /lab-tests; POST, PUT /lab-tests/:id | Clinical and lab read; Admin writes | LB-02 |
| GET /lab-requests?status=; GET /lab-requests/:id | Lab staff, Doctor (own list), Nurse, Admin | LB-03, LB-07 |
| PATCH /lab-requests/:id/sample; POST /lab-requests/:id/results | Lab staff | LB-04 to LB-06 |

## API (Increment 4)

| Method and path | Roles | SRS |
| --- | --- | --- |
| GET /pharmacy/medicines?search=, /pharmacy/medicines/:id; POST, PUT /pharmacy/medicines/:id | Pharmacist, Admin | PH-01 |
| POST /pharmacy/medicines/:id/batches (receive stock); POST /pharmacy/batches/:id/adjustments | Pharmacist | PH-02, PH-06 |
| GET /pharmacy/prescriptions?status=; GET /pharmacy/prescriptions/:id; POST /pharmacy/prescriptions/:id/dispense | Pharmacist | PH-03 to PH-05 |
| GET /pharmacy/alerts (low stock, expiring within 30 days) | Pharmacist, Admin | PH-07, PH-08 |
| GET /bills?status=Outstanding&search=; GET /bills/:id | Accountant, Admin, Receptionist (read only) | BL-07, BL-10 |
| POST /bills/:id/items; PUT /bills/:id/discount; POST /bills/:id/invoice | Accountant, Admin; frozen after invoicing | BL-02, BL-03, BL-04 |
| POST /bills/:id/payments; GET /bills/payments/:id (receipt) | Accountant, Admin | BL-05, BL-06, BL-08 |
| PATCH /bills/:id/cancel | Admin, only when nothing is paid | BL-09 |

## API (Increment 5)

| Method and path | Roles | SRS |
| --- | --- | --- |
| GET /wards, /wards/:id, /wards/available-beds | Admin, Doctor, Nurse, Receptionist | IP-03 |
| POST, PUT /wards/:id; POST /wards/:id/beds; PATCH /wards/beds/:id/status | Admin | IP-01 |
| GET /admissions?status=&wardId=&search=; GET /admissions/:id | Admin, Doctor, Nurse, Receptionist, Accountant | IP-10 |
| POST /admissions | Admin, Receptionist, Doctor, Nurse | IP-02, IP-04 |
| POST /admissions/:id/charges (bed days to the bill) | Ward roles, Accountant | IP-08 |
| POST /admissions/:id/discharge (summary, followUp, override) | Doctor, Admin; override Admin only | IP-07, BL-11 |
| GET, POST, PUT /staff/employees/:id; PATCH /staff/employees/:id/status | Admin | SM-01 to SM-03, SM-08 |
| GET, PUT /staff/attendance | Admin | SM-04 |
| GET, POST /staff/leaves; PATCH /staff/leaves/:id | Admin | SM-05, SM-06 |
| GET /reports (list for my role); GET /reports/:type?from=&to= | patients, appointments: Admin, Receptionist, Doctor; revenue: Admin, Accountant; pharmacy: Admin, Pharmacist; laboratory: Admin, LabStaff, Doctor; staff: Admin | RP-01 to RP-06, RP-09 |
| GET /dashboard | All, widgets by role | DB-01 to DB-07 |

Bed charges: days = calendar days from admission to today (or discharge), minimum 1, times the ward's daily rate.
Reports print from `/print/report/:type` (use "Save as PDF" in the print dialog) and export as CSV, which opens in Excel.

Print pages (open in a new tab): `/print/prescription/:visitId`, `/print/lab/:requestId`, `/print/invoice/:billId`, `/print/receipt/:paymentId`, `/print/report/:type`.
The hospital name and address on printouts are in `client/src/config/hospital.js`.

## Forgotten administrator password

On the server machine, in `server`: `npm run reset-admin`. Type the new password twice (it is not shown).
The account is unlocked and the reset is recorded in the audit log. For another administrator account: `npm run reset-admin -- <username>`.
Other users' passwords are reset by an administrator in Users.

## Backup and restore (Windows)

Double-click the files in `ops/`:

| File | What it does |
| --- | --- |
| `schedule-backup.bat` | Run once. Windows then makes a backup every day at 23:00 (or later, if the PC was off) |
| `backup-now.bat` | Makes a backup now |
| `test-restore.bat` | Loads the newest backup into `hms_test`, checks it and removes it. Real data is not touched. Run it every month |
| `restore.bat` | Replaces the real data with a backup you choose. Stop the server first |

A backup holds the database and the uploaded patient documents. The last 7 daily and 4 weekly backups are kept.
They go to `C:\HMS-Backups` (the drive HMS is on). Set `BACKUP_DIR` in `server\.env` to another disk or USB drive, so that a failed disk does not take the backups with it.
Backups contain patient data and are not encrypted: keep that disk locked away. Each run is recorded in `backup.log` in the backup folder.

If the server PC is lost: copy HMS to a new PC, run `setup.bat` (no sample data), set `BACKUP_DIR`, then run `ops\restore.bat`. Logins and passwords are the ones in the backup.

## Online demo (sample data only)

`Dockerfile` and `demo/` put the client, the API and MySQL in one container, for showing HMS to people through a link on a free container host.
It is not for a hospital: there are no backups, and the data is created again from `seed.sql` at every start, so changes are lost. Never enter real patients.

1. Create a container from this repository on the host (SnapDeploy needs no card; Render asks for one and can use `render.yaml`). It uses the `Dockerfile` here, port 10000 and 512 MB of memory.
2. Set one environment variable, `DEMO_PASSWORD` (8+ characters, letters and numbers). Every login, `admin` included, uses it instead of `Test1234`.
3. Deploy. The host shows the link.

## Testing (HMS-08)

102 automated API tests cover every Must requirement in HMS-03. Run them after any change:

1. Once only, in MySQL Workbench as root: `GRANT ALL PRIVILEGES ON hms_test.* TO 'hms'@'localhost';`
2. In `server`: `npm test` (about 12 seconds; the last lines must say `# fail 0`).

The tests build their own database `hms_test` from `database/schema.sql` and `seed.sql`; your `hms` database and `uploads` folder are never touched.
Each test name starts with its case ID and ends with the requirement IDs it proves, e.g. `TC-AP-02 ... [AP-03, BR-03]`.

## Security in place

bcrypt passwords (cost 10), JWT in an httpOnly cookie, 15-minute idle timeout (server and browser),
account lock after 5 failed logins for 15 minutes, 10 login attempts per minute per IP,
role check on every API route, parameterised SQL, helmet headers, read-only audit log.
