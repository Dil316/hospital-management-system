// HMS-08 module 2: departments, doctors, patients, appointments (DM, PM, AP).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApi, stopApi, loggedIn, today } = require('./helpers');

let db; let admin; let rec; let doc; let nurse; let acc;
const T = today();
const TOMORROW = today(1);
const freeSlot = async (doctorId, date) => (await rec.get(`/doctors/${doctorId}/slots?date=${date}`)).data.slots.find((s) => s.status === 'free');

before(async () => {
  db = await startApi();
  admin = await loggedIn('admin', 'Admin1234');
  rec = await loggedIn('reception1');
  doc = await loggedIn('dr.perera');
  nurse = await loggedIn('nurse1');
  acc = await loggedIn('acc1');
});
after(() => stopApi(db));

describe('Departments and doctors', () => {
  let depId; let doctorId;
  it('TC-DM-01 the administrator adds and edits a department; others cannot [DM-04]', async () => {
    const r = await admin.post('/departments', { name: 'Orthopaedics', description: 'Bones and joints' });
    assert.equal(r.status, 201);
    depId = r.data.department_id;
    assert.equal((await admin.put(`/departments/${depId}`, { name: 'Orthopaedic Surgery', isActive: true })).status, 200);
    assert.equal((await rec.post('/departments', { name: 'Not allowed' })).status, 403);
  });

  it('TC-DM-02 adds a doctor with registration number, fee and department, plus a login [DM-01, DM-03]', async () => {
    const r = await admin.post('/doctors', { departmentId: depId, fullName: 'Dr. Kasun Silva', specialisation: 'Orthopaedic Surgeon', registrationNo: 'SLMC-90001',
      phone: '0771230000', email: 'kasun@example.com', consultationFee: 2500, username: 'dr.kasun', password: 'Kasun1234' });
    assert.equal(r.status, 201);
    doctorId = r.data.doctor_id;
    assert.equal(r.data.department_id, depId);
    const dup = await admin.post('/doctors', { departmentId: depId, fullName: 'Dr. Other', specialisation: 'Physician', registrationNo: 'SLMC-90001',
      phone: '0771230001', consultationFee: 1, username: 'dr.other', password: 'Other1234' });
    assert.equal(dup.status, 409, 'registration number is unique');
    assert.equal((await loggedIn('dr.kasun', 'Kasun1234')).ip.length > 0, true);
  });

  it('TC-DM-03 updates doctor details [DM-02]', async () => {
    const r = await admin.put(`/doctors/${doctorId}`, { departmentId: depId, fullName: 'Dr. Kasun Silva', specialisation: 'Orthopaedic Surgeon',
      registrationNo: 'SLMC-90001', phone: '0771230000', consultationFee: 3000 });
    assert.equal(r.status, 200);
    assert.equal(Number(r.data.consultation_fee), 3000);
  });

  it('TC-DM-04 sets a weekly schedule; slots follow it [DM-05, AP-02]', async () => {
    const r = await admin.put(`/doctors/${doctorId}/schedule`, { sessions: [1, 2, 3, 4, 5, 6, 7].map((d) => ({ dayOfWeek: d, startTime: '09:00', endTime: '10:00', slotMinutes: 20 })) });
    assert.equal(r.status, 200);
    const s = await rec.get(`/doctors/${doctorId}/slots?date=${TOMORROW}`);
    assert.deepEqual(s.data.slots.map((x) => x.time), ['09:00', '09:20', '09:40']);
    const bad = await admin.put(`/doctors/${doctorId}/schedule`, { sessions: [{ dayOfWeek: 1, startTime: '10:00', endTime: '09:00', slotMinutes: 15 }] });
    assert.equal(bad.status, 400, 'end before start');
  });

  it('TC-DM-05 leave blocks booking on that date [DM-06, BR-04]', async () => {
    assert.equal((await admin.post(`/doctors/${doctorId}/leaves`, { leaveDate: TOMORROW, reason: 'Conference' })).status, 201);
    const s = await rec.get(`/doctors/${doctorId}/slots?date=${TOMORROW}`);
    assert.equal(s.data.onLeave, true);
    assert.equal(s.data.slots.length, 0);
    const b = await rec.post('/appointments', { patientId: 1, doctorId, date: TOMORROW, slotTime: '09:00' });
    assert.ok([400, 409].includes(b.status), `booking on leave refused (${b.status})`);
  });

  it('TC-DM-06 lists doctors by department, with specialisation [DM-07]', async () => {
    const r = await rec.get(`/doctors?departmentId=${depId}`);
    assert.equal(r.status, 200);
    assert.ok(r.data.length >= 1 && r.data.every((d) => d.department_id === depId && d.specialisation));
  });
});

describe('Patients', () => {
  let p;
  it('TC-PM-01 registers a patient with the required details and gives an ID P-YYYY-NNNNN [PM-01, PM-02, BR-01]', async () => {
    const r = await rec.post('/patients', { fullName: 'Amara Dissanayake', dateOfBirth: '1990-04-12', gender: 'Female', nic: '199010312345',
      phone: '0712345678', address: 'Kandy', emergencyName: 'Sunil', emergencyPhone: '0718765432', bloodGroup: 'O+', allergies: 'Penicillin' });
    assert.equal(r.status, 201);
    p = r.data;
    assert.match(p.patient_code, new RegExp(`^P-${T.slice(0, 4)}-\\d{5}$`));
    const r2 = await rec.post('/patients', { fullName: 'Baby Dissanayake', dateOfBirth: '2025-01-01', gender: 'Male', phone: '0712345678' });
    assert.equal(r2.status, 201, 'NIC is optional for a child');
    assert.notEqual(r2.data.patient_code, p.patient_code);
    assert.equal(Number(r2.data.patient_code.slice(7)), Number(p.patient_code.slice(7)) + 1, 'numbers run in order');
  });

  it('TC-PM-02 warns of a duplicate NIC, and of the same name + date of birth + phone [PM-03]', async () => {
    const nic = await rec.post('/patients', { fullName: 'Someone Else', dateOfBirth: '1980-01-01', gender: 'Male', nic: '199010312345', phone: '0700000000' });
    assert.equal(nic.status, 409);
    const same = { fullName: 'Amara Dissanayake', dateOfBirth: '1990-04-12', gender: 'Female', phone: '0712345678' };
    const dup = await rec.post('/patients', same);
    assert.equal(dup.status, 409);
    assert.match(dup.message, new RegExp(p.patient_code));
    assert.equal((await rec.post('/patients', { ...same, confirmDuplicate: true })).status, 201, 'staff can confirm it is a different person');
  });

  it('TC-PM-03 updates patient details (receptionist, admin only) [PM-04]', async () => {
    const body = { fullName: 'Amara Dissanayake', dateOfBirth: '1990-04-12', gender: 'Female', nic: '199010312345', phone: '0719999999', address: 'Colombo 05' };
    const r = await rec.put(`/patients/${p.patient_id}`, body);
    assert.equal(r.status, 200);
    assert.equal(r.data.phone, '0719999999');
    assert.equal((await doc.put(`/patients/${p.patient_id}`, body)).status, 403);
  });

  it('TC-PM-04 searches by ID, name, NIC or phone, including partial text [PM-05]', async () => {
    for (const q of [p.patient_code, 'Dissan', '19901031', '9999999']) {
      const r = await acc.get(`/patients?search=${encodeURIComponent(q)}`);
      assert.ok(r.data.some((x) => x.patient_id === p.patient_id), q);
    }
  });

  it('TC-PM-05 uploads PDF, JPG and PNG up to 5 MB; refuses other types, fakes and larger files [PM-07]', async () => {
    const pdf = Buffer.from('%PDF-1.4\n%test\n');
    assert.equal((await rec.upload(`/patients/${p.patient_id}/documents`, { title: 'Old report' }, { bytes: pdf, type: 'application/pdf', name: 'r.pdf' })).status, 201);
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    assert.equal((await rec.upload(`/patients/${p.patient_id}/documents`, { title: 'X-ray' }, { bytes: png, type: 'image/png', name: 'x.png' })).status, 201);
    const exe = await rec.upload(`/patients/${p.patient_id}/documents`, { title: 'Bad' }, { bytes: Buffer.from('MZ'), type: 'application/x-msdownload', name: 'a.exe' });
    assert.equal(exe.status, 400);
    const fake = await rec.upload(`/patients/${p.patient_id}/documents`, { title: 'Fake' }, { bytes: Buffer.from('not a pdf'), type: 'application/pdf', name: 'f.pdf' });
    assert.equal(fake.status, 400, 'checked by content, not by name');
    const big = Buffer.concat([pdf, Buffer.alloc(5 * 1024 * 1024)]);
    assert.ok([400, 413].includes((await rec.upload(`/patients/${p.patient_id}/documents`, { title: 'Big' }, { bytes: big, type: 'application/pdf', name: 'b.pdf' })).status));
  });

  it('TC-PM-06 authorised users list and download documents; others cannot [PM-08]', async () => {
    const list = await doc.get(`/patients/${p.patient_id}/documents`);
    assert.equal(list.data.length, 2);
    const res = await doc.raw(`/patients/${p.patient_id}/documents/${list.data[0].document_id}`, { headers: { Cookie: doc.cookie } });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/pdf');
    assert.match(res.headers.get('content-disposition') || '', /filename=/);
    assert.equal((await acc.get(`/patients/${p.patient_id}/documents`)).status, 403);
  });

  it('TC-PM-07 shows the patient history on one timeline, newest first [PM-06]', async () => {
    const r = await rec.get(`/patients/1/history`);
    assert.equal(r.status, 200);
    const times = r.data.map((x) => x.event_at);
    assert.deepEqual(times, [...times].sort().reverse());
  });
});

describe('Appointments', () => {
  let appt;
  it('TC-AP-01 books an appointment in a free slot, with a queue number [AP-01, AP-02]', async () => {
    const s = await freeSlot(1, TOMORROW);
    const r = await rec.post('/appointments', { patientId: 1, doctorId: 1, date: TOMORROW, slotTime: s.time });
    assert.equal(r.status, 201);
    appt = r.data;
    assert.equal(appt.status, 'Booked');
    assert.ok(appt.queue_no >= 1);
    const after = await rec.get(`/doctors/1/slots?date=${TOMORROW}`);
    assert.equal(after.data.slots.find((x) => x.time === s.time).status, 'booked');
  });

  it('TC-AP-02 refuses a second appointment in the same doctor slot, even when sent at the same moment [AP-03, BR-03]', async () => {
    const s = await freeSlot(1, TOMORROW);
    const results = await Promise.all([2, 3, 4, 5].map((pid) => rec.post('/appointments', { patientId: pid, doctorId: 1, date: TOMORROW, slotTime: s.time })));
    assert.equal(results.filter((x) => x.status === 201).length, 1);
    assert.ok(results.filter((x) => x.status !== 201).every((x) => x.status === 409));
  });

  it('TC-AP-03 refuses a slot outside the schedule or in the past [AP-02, BR-04]', async () => {
    assert.ok([400, 409].includes((await rec.post('/appointments', { patientId: 1, doctorId: 1, date: TOMORROW, slotTime: '00:07' })).status));
    assert.ok([400, 409].includes((await rec.post('/appointments', { patientId: 1, doctorId: 1, date: today(-1), slotTime: '10:00' })).status));
  });

  it('TC-AP-04 reschedules to another free slot and frees the old one [AP-05]', async () => {
    const s = await freeSlot(1, today(2));
    const r = await rec.put(`/appointments/${appt.appointment_id}/reschedule`, { date: today(2), slotTime: s.time });
    assert.equal(r.status, 200);
    assert.equal(r.data.appt_date, today(2));
    const old = await rec.get(`/doctors/1/slots?date=${TOMORROW}`);
    assert.equal(old.data.slots.find((x) => x.time === appt.slot_time.slice(0, 5)).status, 'free');
  });

  it('TC-AP-05 cancels with a reason; a cancelled slot can be booked again [AP-04]', async () => {
    assert.equal((await rec.patch(`/appointments/${appt.appointment_id}/status`, { status: 'Cancelled' })).status, 400, 'reason required');
    const r = await rec.patch(`/appointments/${appt.appointment_id}/status`, { status: 'Cancelled', reason: 'Patient travelling' });
    assert.equal(r.status, 200);
    assert.equal(r.data.status, 'Cancelled');
    const again = await rec.post('/appointments', { patientId: 2, doctorId: 1, date: r.data.appt_date, slotTime: r.data.slot_time.slice(0, 5) });
    assert.equal(again.status, 201);
  });

  it('TC-AP-06 books a walk-in for today and moves it through the statuses, each by the right role [AP-09, AP-06]', async () => {
    const w = await rec.post('/appointments/walk-in', { patientId: 3, doctorId: 1 });
    assert.equal(w.status, 201);
    assert.equal(w.data.appt_date, T);
    assert.equal(w.data.is_walk_in, 1);
    const id = w.data.appointment_id;
    assert.equal((await nurse.patch(`/appointments/${id}/status`, { status: 'CheckedIn' })).data.status, 'CheckedIn');
    assert.equal((await rec.patch(`/appointments/${id}/status`, { status: 'InConsultation' })).status, 403, 'only the doctor starts');
    assert.equal((await doc.patch(`/appointments/${id}/status`, { status: 'InConsultation' })).data.status, 'InConsultation');
    assert.equal((await doc.patch(`/appointments/${id}/status`, { status: 'Completed' })).data.status, 'Completed');
    assert.equal((await rec.patch(`/appointments/${id}/status`, { status: 'Cancelled', reason: 'x' })).status, 409, 'a completed appointment cannot be cancelled');
  });

  it('TC-AP-07 marks a no-show [AP-06]', async () => {
    const s = await freeSlot(1, TOMORROW);
    const b = await rec.post('/appointments', { patientId: 4, doctorId: 1, date: TOMORROW, slotTime: s.time });
    assert.equal((await rec.patch(`/appointments/${b.data.appointment_id}/status`, { status: 'NoShow' })).data.status, 'NoShow');
  });

  it('TC-AP-08 shows a day list and a week view per doctor [AP-08]', async () => {
    const day = await rec.get(`/appointments?from=${TOMORROW}&doctorId=1`);
    assert.equal(day.status, 200);
    assert.ok(day.data.every((a) => a.appt_date === TOMORROW && a.doctor_id === 1));
    const week = await rec.get(`/appointments/week?from=${T}&doctorId=1`);
    assert.equal(week.status, 200);
    assert.ok(Array.isArray(week.data.rows));
  });

  it('TC-AP-09 a doctor sees only their own queue for today, in order [AP-10]', async () => {
    for (const pid of [4, 5]) await rec.post('/appointments/walk-in', { patientId: pid, doctorId: 1 });
    const r = await doc.get(`/appointments?from=${T}`);
    assert.ok(r.data.length >= 2);
    assert.ok(r.data.every((a) => a.doctor_id === 1));
    const q = r.data.map((a) => a.queue_no);
    assert.deepEqual(q, [...q].sort((a, b) => a - b));
  });
});
