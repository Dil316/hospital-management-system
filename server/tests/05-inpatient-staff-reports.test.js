// HMS-08 module 5: wards and admissions, staff, reports, dashboard (IP, SM, RP, DB).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApi, stopApi, loggedIn, today } = require('./helpers');

let db; let admin; let rec; let doc; let nurse; let acc; let pharm; let lab;
let adm;
const MONTH = { from: `${today().slice(0, 8)}01`, to: today() };
const q = (o) => new URLSearchParams(o).toString();

before(async () => {
  db = await startApi();
  admin = await loggedIn('admin', 'Admin1234');
  rec = await loggedIn('reception1');
  doc = await loggedIn('dr.perera');
  nurse = await loggedIn('nurse1');
  acc = await loggedIn('acc1');
  pharm = await loggedIn('pharm1');
  lab = await loggedIn('lab1');
});
after(() => stopApi(db));

describe('Wards and admissions', () => {
  let wardId; let bedId;
  it('TC-IP-01 the administrator manages wards (name, type, daily rate) and beds [IP-01]', async () => {
    const w = await admin.post('/wards', { name: 'Ward 9 - Surgical', wardType: 'General', dailyRate: 3000 });
    assert.equal(w.status, 201);
    wardId = w.data.ward_id;
    const b = await admin.post(`/wards/${wardId}/beds`, { bedNo: 'S1' });
    assert.equal(b.status, 201);
    bedId = b.data.beds[0].bed_id;
    assert.equal((await admin.post(`/wards/${wardId}/beds`, { bedNo: 'S1' })).status, 409, 'bed numbers are unique in a ward');
    assert.equal((await rec.post('/wards', { name: 'No', wardType: 'General', dailyRate: 1 })).status, 403);
  });

  it('TC-IP-02 shows free, occupied and maintenance beds for each ward [IP-03]', async () => {
    const r = await rec.get('/wards');
    const w = r.data.find((x) => x.ward_id === wardId);
    assert.equal(Number(w.beds), 1);
    assert.equal(Number(w.available), 1);
  });

  it('TC-IP-03 admits a patient with doctor, bed, date, time and reason [IP-02]', async () => {
    const r = await rec.post('/admissions', { patientId: 3, doctorId: 1, bedId, reason: 'Appendicitis, post-op care', admittedAt: `${today(-2)} 09:30` });
    assert.equal(r.status, 201, r.message);
    adm = r.data;
    assert.equal(adm.admitted_at, `${today(-2)} 09:30`);
    assert.equal(adm.ward_name, 'Ward 9 - Surgical');
    assert.equal(Number(adm.days), 2);
  });

  it('TC-IP-04 an occupied bed cannot be given to a second patient, even at the same moment [IP-04, BR-08]', async () => {
    const r = await rec.post('/admissions', { patientId: 4, doctorId: 1, bedId, reason: 'Test' });
    assert.equal(r.status, 409);
    const beds = (await rec.get('/wards/available-beds')).data.slice(0, 1);
    const race = await Promise.all([1, 4, 5].map((pid) => rec.post('/admissions', { patientId: pid, doctorId: 1, bedId: beds[0].bed_id, reason: 'Race' })));
    assert.equal(race.filter((x) => x.status === 201).length, 1);
    assert.equal((await rec.post('/admissions', { patientId: 3, doctorId: 1, bedId: beds[0].bed_id + 1, reason: 'Again' })).status, 409, 'already admitted');
  });

  it('TC-IP-05 lists current inpatients by ward [IP-10]', async () => {
    const r = await nurse.get(`/admissions?status=Admitted&wardId=${wardId}`);
    assert.equal(r.data.length, 1);
    assert.equal(r.data[0].patient_id, 3);
  });

  it('TC-IP-06 bed charges = days stayed × daily rate, a part day counting as one [IP-08, BR-09]', async () => {
    const r = await acc.post(`/admissions/${adm.admission_id}/charges`);
    assert.equal(r.data.charged_days, 2);
    assert.equal(Number(r.data.balance), 6000);
    assert.equal((await acc.post(`/admissions/${adm.admission_id}/charges`)).data.charged_days, 2, 'not charged twice');
    const fresh = (await rec.get('/admissions?status=Admitted')).data.find((x) => x.ward_name !== 'Ward 9 - Surgical');
    assert.equal(Number(fresh.days), 1, 'admitted today counts as one day');
  });

  it('TC-IP-07 discharge is blocked while the bill is unpaid; only the administrator can override [BL-11, Should]', async () => {
    const body = { summary: 'Wound healing well. Sutures out on day 10.', followUp: 'Surgical clinic in 1 week' };
    const r = await doc.post(`/admissions/${adm.admission_id}/discharge`, body);
    assert.equal(r.status, 409);
    assert.match(r.message, /6000\.00 is unpaid/);
    assert.equal((await doc.post(`/admissions/${adm.admission_id}/discharge`, { ...body, override: true })).status, 403);
    assert.equal((await rec.post(`/admissions/${adm.admission_id}/discharge`, body)).status, 403);
  });

  it('TC-IP-08 after payment the doctor discharges with date, summary and follow-up; the bed is free again [IP-07]', async () => {
    const bill = (await acc.get(`/admissions/${adm.admission_id}`)).data.bills[0];
    await acc.post(`/bills/${bill.bill_id}/payments`, { amount: 6000, method: 'Cash' });
    const r = await doc.post(`/admissions/${adm.admission_id}/discharge`, { summary: 'Wound healing well. Sutures out on day 10.', followUp: 'Surgical clinic in 1 week' });
    assert.equal(r.status, 200, r.message);
    assert.equal(r.data.status, 'Discharged');
    assert.ok(r.data.discharged_at);
    assert.equal(r.data.follow_up, 'Surgical clinic in 1 week');
    assert.equal(Number((await rec.get('/wards')).data.find((x) => x.ward_id === wardId).available), 1);
    assert.equal((await rec.get(`/admissions/${adm.admission_id}`)).data.discharge_summary, undefined, 'summary hidden from the receptionist (MR-10)');
  });
});

describe('Staff', () => {
  let empId;
  it('TC-SM-01 registers an employee with name, NIC, designation, department, contact and joining date [SM-01, SM-03]', async () => {
    const r = await admin.post('/staff/employees', { fullName: 'Saman Kumara', nic: '198812345678', designation: 'Security Officer', departmentId: 1, phone: '0718889990', joinedOn: '2025-02-01' });
    assert.equal(r.status, 201);
    empId = r.data.employee_id;
    assert.equal(r.data.department_name, 'General Medicine');
    assert.equal((await admin.post('/staff/employees', { fullName: 'Dup', nic: '198812345678', designation: 'X1', departmentId: 1, phone: '0718889990', joinedOn: '2025-02-01' })).status, 409);
    assert.equal((await acc.get('/staff/employees')).status, 403);
  });

  it('TC-SM-02 updates and deactivates an employee (kept, not deleted) [SM-02]', async () => {
    const r = await admin.put(`/staff/employees/${empId}`, { fullName: 'Saman Kumara', nic: '198812345678', designation: 'Senior Security Officer', departmentId: 2, phone: '0718889990', joinedOn: '2025-02-01' });
    assert.equal(r.data.designation, 'Senior Security Officer');
    assert.equal(r.data.department_name, 'Paediatrics');
    assert.equal((await admin.patch(`/staff/employees/${empId}/status`, { isActive: false })).data.is_active, 0);
    assert.ok((await admin.get('/staff/employees?includeInactive=true')).data.some((e) => e.employee_id === empId));
    await admin.patch(`/staff/employees/${empId}/status`, { isActive: true });
  });

  it('TC-SM-03 records daily attendance with in and out times; out must follow in; no future dates [SM-04]', async () => {
    assert.equal((await admin.put('/staff/attendance', { employeeId: empId, date: today(), timeIn: '08:00', timeOut: '07:00' })).status, 400);
    assert.equal((await admin.put('/staff/attendance', { employeeId: empId, date: today(1), timeIn: '08:00' })).status, 400);
    const r = await admin.put('/staff/attendance', { employeeId: empId, date: today(), timeIn: '08:00', timeOut: '16:30' });
    const row = r.data.find((x) => x.employee_id === empId);
    assert.deepEqual([row.time_in, row.time_out], ['08:00', '16:30']);
  });

  it('TC-SM-04 records leave with type and dates; overlaps are refused; the administrator approves [SM-05, SM-06]', async () => {
    const r = await admin.post('/staff/leaves', { employeeId: empId, leaveType: 'Annual', startDate: today(), endDate: today(2), reason: 'Family event' });
    assert.equal(r.status, 201);
    const l = r.data.find((x) => x.employee_id === empId);
    assert.equal(l.days, 3);
    assert.equal(l.status, 'Pending');
    assert.equal((await admin.post('/staff/leaves', { employeeId: empId, leaveType: 'Sick', startDate: today(1), endDate: today(1) })).status, 409);
    assert.equal((await admin.patch(`/staff/leaves/${l.leave_id}`, { status: 'Approved' })).status, 200);
    assert.equal((await admin.patch(`/staff/leaves/${l.leave_id}`, { status: 'Rejected' })).status, 409);
  });
});

describe('Reports', () => {
  it('TC-RP-01 each role sees only its reports [RP-09]', async () => {
    const keys = async (c) => (await c.get('/reports')).data.map((r) => r.key);
    assert.deepEqual(await keys(admin), ['patients', 'appointments', 'revenue', 'pharmacy', 'laboratory', 'staff']);
    assert.deepEqual(await keys(acc), ['revenue']);
    assert.deepEqual(await keys(pharm), ['pharmacy']);
    assert.deepEqual(await keys(lab), ['laboratory']);
    assert.deepEqual(await keys(nurse), []);
    assert.equal((await rec.get(`/reports/revenue?${q(MONTH)}`)).status, 403);
  });

  it('TC-RP-02 patient registrations by date range, gender and age group [RP-01]', async () => {
    const all = (await rec.get(`/reports/patients?${q({ from: '2026-01-01', to: today() })}`)).data;
    assert.equal(all.summary[0].value, 5);
    const f = (await rec.get(`/reports/patients?${q({ from: '2026-01-01', to: today(), gender: 'Female' })}`)).data;
    assert.ok(f.sections[0].rows.every((r) => Number(r.male) === 0));
    assert.ok(f.summary[0].value < 5);
    const none = (await rec.get(`/reports/patients?${q({ from: '2020-01-01', to: '2020-12-31' })}`)).data;
    assert.equal(none.summary[0].value, 0);
  });

  it('TC-RP-03 appointments by doctor, department, status and date range [RP-02]', async () => {
    const a = await rec.post('/appointments/walk-in', { patientId: 1, doctorId: 1 });
    await rec.patch(`/appointments/${a.data.appointment_id}/status`, { status: 'NoShow' });
    const r = (await rec.get(`/reports/appointments?${q({ ...MONTH, doctorId: 1, status: 'NoShow' })}`)).data;
    assert.ok(r.sections[1].rows.length >= 1);
    assert.ok(r.sections[1].rows.every((x) => x.status === 'NoShow'));
    const dep = (await rec.get(`/reports/appointments?${q({ ...MONTH, departmentId: 3 })}`)).data;
    assert.ok(dep.sections[0].rows.every((x) => x.department === 'Cardiology'));
  });

  it('TC-RP-04 revenue by date range and source; collected money matches the payments [RP-03]', async () => {
    const r = (await acc.get(`/reports/revenue?${q(MONTH)}`)).data;
    const src = r.sections[0].rows.map((x) => x.source);
    assert.ok(src.includes('Admission'));
    const [[{ paid }]] = await db.query('SELECT COALESCE(SUM(amount),0) AS paid FROM payments');
    assert.equal(r.summary.find((s) => s.label.startsWith('Collected')).value, Number(paid));
  });

  it('TC-RP-05 pharmacy: stock levels, low stock, expiring batches, medicines dispensed [RP-04]', async () => {
    const r = (await pharm.get(`/reports/pharmacy?${q(MONTH)}`)).data;
    assert.equal(r.sections.length, 3);
    assert.ok(r.sections[0].rows.some((x) => x.name === 'Amlodipine' && x.level === 'Low'));
    assert.ok(r.sections[1].rows.some((x) => x.batch_no === 'CTZ-4410'));
  });

  it('TC-RP-06 laboratory: tests by type and status, average turnaround [RP-05]', async () => {
    const r = (await lab.get(`/reports/laboratory?${q(MONTH)}`)).data;
    assert.deepEqual(r.sections.map((s) => s.title), ['By status', 'By test']);
    assert.ok(r.summary.some((s) => /turnaround/.test(s.label)));
  });

  it('TC-RP-07 staff: attendance and leave by date range [RP-06]', async () => {
    const r = (await admin.get(`/reports/staff?${q({ from: today(), to: today(3) })}`)).data;
    assert.ok(r.sections[0].rows.some((x) => x.employee === 'Saman Kumara' && Number(x.days_present) === 1 && Number(x.hours) === 8.5));
    assert.ok(r.sections[1].rows.some((x) => x.employee === 'Saman Kumara' && x.status === 'Approved'));
  });

  it('TC-RP-08 a start date after the end date is refused [RP-01 to RP-06]', async () => {
    assert.equal((await admin.get(`/reports/patients?${q({ from: today(), to: '2026-01-01' })}`)).status, 400);
  });

  it('TC-NFR-02 each report over a month of data is ready within 5 seconds [NFR-02]', async () => {
    for (const t of ['patients', 'appointments', 'revenue', 'pharmacy', 'laboratory', 'staff']) {
      const start = Date.now();
      assert.equal((await admin.get(`/reports/${t}?${q(MONTH)}`)).status, 200);
      assert.ok(Date.now() - start < 5000, t);
    }
  });
});

describe('Dashboard', () => {
  it('TC-DB-01 every role sees total patients and today\'s appointments by status where relevant [DB-01, DB-02]', async () => {
    const a = (await admin.get('/dashboard')).data;
    const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM patients WHERE is_active = 1');
    assert.equal(a.totalPatients, n);
    const [[{ t }]] = await db.query('SELECT COUNT(*) AS t FROM appointments WHERE appt_date = CURDATE()');
    assert.equal(a.appointmentsToday.total, t);
    assert.equal(a.appointmentsToday.NoShow, 1);
  });

  it('TC-DB-02 revenue today and this month only for the administrator and accountant [DB-03]', async () => {
    assert.ok((await acc.get('/dashboard')).data.revenue);
    for (const c of [rec, doc, nurse, pharm, lab]) assert.equal((await c.get('/dashboard')).data.revenue, undefined);
    const [[{ paid }]] = await db.query('SELECT COALESCE(SUM(amount),0) AS paid FROM payments WHERE DATE(paid_at) = CURDATE()');
    assert.equal(Number((await admin.get('/dashboard')).data.revenue.today), Number(paid));
  });

  it('TC-DB-03 pending lab requests and pharmacy alerts appear for the roles that act on them [DB-04, DB-05, DB-06]', async () => {
    assert.ok('pendingLab' in (await lab.get('/dashboard')).data);
    assert.ok(!('pendingLab' in (await acc.get('/dashboard')).data));
    const p = (await pharm.get('/dashboard')).data.pharmacyAlerts;
    assert.ok(p.lowStock >= 1 && p.expiring >= 1);
    assert.equal((await rec.get('/dashboard')).data.pharmacyAlerts, undefined);
  });

  it('TC-DB-05 revenue chart: one bar per day for the last 7 days, matching the payments, for the administrator and accountant only [DB-03]', async () => {
    const r = (await acc.get('/dashboard')).data.revenueLast7Days;
    assert.equal(r.length, 7);
    assert.equal(r.at(-1).date, today());
    assert.equal(r[0].date, today(-6));
    const [[{ paid }]] = await db.query('SELECT COALESCE(SUM(amount),0) AS paid FROM payments WHERE paid_at >= CURDATE() - INTERVAL 6 DAY');
    assert.equal(r.reduce((s, d) => s + d.total, 0), Number(paid));
    for (const c of [rec, doc, nurse, pharm, lab]) assert.equal((await c.get('/dashboard')).data.revenueLast7Days, undefined);
  });

  it('TC-DB-06 appointments by department over the last 30 days, cancelled ones left out, for the administrator and receptionist [DB-02]', async () => {
    const r = (await rec.get('/dashboard')).data.appointmentsByDepartment;
    const [[{ n }]] = await db.query("SELECT COUNT(*) AS n FROM appointments WHERE status <> 'Cancelled' AND appt_date BETWEEN CURDATE() - INTERVAL 29 DAY AND CURDATE()");
    assert.equal(r.reduce((s, d) => s + d.appointments, 0), n);
    assert.ok(r.some((d) => d.department === 'General Medicine'));
    assert.equal((await doc.get('/dashboard')).data.appointmentsByDepartment, undefined);
  });

  it('TC-DB-04 bed occupancy by ward [DB-07, Could]', async () => {
    const beds = (await nurse.get('/dashboard')).data.beds;
    const occupied = beds.reduce((s, w) => s + Number(w.occupied), 0);
    const [[{ n }]] = await db.query("SELECT COUNT(*) AS n FROM admissions WHERE status = 'Admitted'");
    assert.equal(occupied, n);
  });
});
