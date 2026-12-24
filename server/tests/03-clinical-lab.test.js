// HMS-08 module 3: consultations and medical records, laboratory (MR, LB, IP-09).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApi, stopApi, loggedIn, today } = require('./helpers');

let db; let admin; let rec; let doc; let doc2; let nurse; let lab; let pharm; let acc;
let visit; let labReq;

// A checked-in walk-in for Dr Perera, then a visit opened by the doctor.
async function openVisit(patientId) {
  const a = await rec.post('/appointments/walk-in', { patientId, doctorId: 1 });
  await rec.patch(`/appointments/${a.data.appointment_id}/status`, { status: 'CheckedIn' });
  const v = await doc.post('/visits', { appointmentId: a.data.appointment_id });
  assert.equal(v.status, 201, v.message);
  return { appointmentId: a.data.appointment_id, visitId: v.data.visitId };
}
const billFor = async (visitId) => (await db.query(
  `SELECT bi.item_type, bi.description, bi.quantity, bi.unit_price FROM bill_items bi JOIN bills b ON b.bill_id = bi.bill_id WHERE b.visit_id = ? ORDER BY bi.bill_item_id`, [visitId]))[0];

before(async () => {
  db = await startApi();
  admin = await loggedIn('admin', 'Admin1234');
  rec = await loggedIn('reception1');
  doc = await loggedIn('dr.perera');
  doc2 = await loggedIn('dr.fernando');
  nurse = await loggedIn('nurse1');
  lab = await loggedIn('lab1');
  pharm = await loggedIn('pharm1');
  acc = await loggedIn('acc1');
});
after(() => stopApi(db));

describe('Consultations', () => {
  it('TC-MR-01 a visit opens only for a checked-in patient and is linked to its appointment [IP-09]', async () => {
    const a = await rec.post('/appointments/walk-in', { patientId: 2, doctorId: 1 });
    assert.equal((await doc.post('/visits', { appointmentId: a.data.appointment_id })).status, 409, 'not checked in yet');
    await rec.patch(`/appointments/${a.data.appointment_id}/status`, { status: 'CheckedIn' });
    const v = await doc.post('/visits', { appointmentId: a.data.appointment_id });
    assert.equal(v.status, 201);
    visit = { appointmentId: a.data.appointment_id, visitId: v.data.visitId };
    const got = await doc.get(`/visits/${visit.visitId}`);
    assert.equal(got.data.appointment_id, visit.appointmentId);
    assert.equal(got.data.status, 'Open');
  });

  it('TC-MR-02 the consultation fee goes on the bill when the visit opens [BL-01, BR-13]', async () => {
    const items = await billFor(visit.visitId);
    assert.equal(items.length, 1);
    assert.equal(items[0].item_type, 'Consultation');
    assert.ok(Number(items[0].unit_price) > 0);
  });

  it('TC-MR-03 the nurse records vital signs; out-of-range values are refused [MR-01, Should]', async () => {
    assert.equal((await nurse.post(`/visits/${visit.visitId}/vitals`, { bpSystolic: 120, bpDiastolic: 80, temperatureC: 37.2, pulseBpm: 78, weightKg: 61 })).status, 201);
    assert.equal((await nurse.post(`/visits/${visit.visitId}/vitals`, { temperatureC: 55 })).status, 400);
  });

  it('TC-MR-04 the doctor records symptoms, diagnosis and treatment given [MR-02, MR-05]', async () => {
    const r = await doc.put(`/visits/${visit.visitId}/notes`, { symptoms: 'Fever 3 days, body aches', diagnosis: 'Viral fever', treatmentNotes: 'IV saline 500 ml given in clinic' });
    assert.equal(r.status, 200);
    const v = (await doc.get(`/visits/${visit.visitId}`)).data;
    assert.equal(v.diagnosis, 'Viral fever');
    assert.match(v.treatment_notes, /IV saline/);
  });

  it('TC-MR-05 only a doctor writes a diagnosis, prescription or lab request; nurses cannot [BR-05]', async () => {
    assert.equal((await nurse.put(`/visits/${visit.visitId}/notes`, { diagnosis: 'x' })).status, 403);
    assert.equal((await nurse.post(`/visits/${visit.visitId}/prescriptions`, { items: [{ medicineId: 1, dose: '1', frequency: '1', durationDays: 1, quantity: 1 }] })).status, 403);
    assert.equal((await nurse.post(`/visits/${visit.visitId}/lab-requests`, { testIds: [1] })).status, 403);
  });

  it('TC-MR-06 only the treating doctor changes a visit; another doctor may read it [MR-10, PM-06]', async () => {
    assert.equal((await doc2.get(`/visits/${visit.visitId}`)).status, 200);
    assert.equal((await doc2.put(`/visits/${visit.visitId}/notes`, { diagnosis: 'Something else' })).status, 403);
  });

  it('TC-MR-07 the doctor prescribes from the pharmacy list; it reaches the pharmacy queue [MR-03, MR-04]', async () => {
    const meds = await doc.get('/medicines?search=Parac');
    assert.ok(meds.data.length >= 1);
    const r = await doc.post(`/visits/${visit.visitId}/prescriptions`, { items: [
      { medicineId: meds.data[0].medicine_id, dose: '500 mg', frequency: '3 times a day', durationDays: 5, quantity: 15, instructions: 'After meals' }] });
    assert.equal(r.status, 201);
    assert.equal((await doc.post(`/visits/${visit.visitId}/prescriptions`, { items: [{ medicineId: 99999, dose: '1', frequency: '1', durationDays: 1, quantity: 1 }] })).status >= 400, true);
    const q = await pharm.get('/pharmacy/prescriptions');
    assert.ok(q.data.some((x) => x.visit_id === visit.visitId || x.patient_id === 2));
  });

  it('TC-MR-08 attaches a medical report to the visit [MR-07]', async () => {
    const pdf = Buffer.from('%PDF-1.4\n%ecg\n');
    const r = await doc.upload('/patients/2/documents', { title: 'ECG tracing', visitId: visit.visitId }, { bytes: pdf, type: 'application/pdf', name: 'ecg.pdf' });
    assert.equal(r.status, 201);
    const v = (await doc.get(`/visits/${visit.visitId}`)).data;
    assert.ok(v.documents.some((d) => d.title === 'ECG tracing'));
  });

  it('TC-MR-09 clinical data is shown only to doctors and nurses [MR-10]', async () => {
    for (const c of [rec, pharm, acc, lab]) assert.equal((await c.get(`/visits/${visit.visitId}`)).status, 403);
    const h = await rec.get('/patients/2/history');
    const row = h.data.find((x) => x.type === 'Visit');
    assert.ok(row, 'visit is on the timeline');
    assert.equal(row.detail, null, 'diagnosis hidden from the receptionist');
    const hd = await doc.get('/patients/2/history');
    assert.equal(hd.data.find((x) => x.type === 'Visit').detail, 'Viral fever');
  });
});

describe('Laboratory', () => {
  let testId;
  it('TC-LB-01 the administrator manages the test catalogue: name, sample type, price, normal range, unit [LB-02]', async () => {
    const r = await admin.post('/lab-tests', { name: 'Serum Uric Acid', sampleType: 'Blood', unit: 'mg/dL', normalMin: 3.5, normalMax: 7.2, price: 900 });
    assert.equal(r.status, 201);
    testId = r.data.test_id;
    assert.equal((await admin.post('/lab-tests', { name: 'Haemoglobin', sampleType: 'Blood', price: 1 })).status, 409, 'names are unique');
    assert.equal((await admin.post('/lab-tests', { name: 'Bad Range', sampleType: 'Blood', normalMin: 5, normalMax: 1, price: 1 })).status, 400);
    assert.equal((await lab.post('/lab-tests', { name: 'Not Admin', sampleType: 'Blood', price: 1 })).status, 403);
    assert.equal((await admin.put(`/lab-tests/${testId}`, { name: 'Serum Uric Acid', sampleType: 'Blood', unit: 'mg/dL', normalMin: 3.5, normalMax: 7.0, price: 950 })).status, 200);
  });

  it('TC-LB-02 the doctor requests one or more tests; each is charged to the bill at today\'s price [LB-01, LB-10, BR-13]', async () => {
    const tests = (await doc.get('/lab-tests')).data;
    const fbc = tests.find((t) => t.name === 'Haemoglobin');
    const r = await doc.post(`/visits/${visit.visitId}/lab-requests`, { testIds: [testId, fbc.test_id] });
    assert.equal(r.status, 201, r.message);
    const v = (await doc.get(`/visits/${visit.visitId}`)).data;
    labReq = v.labRequests.at(-1);
    const items = (await billFor(visit.visitId)).filter((i) => i.item_type === 'Laboratory');
    assert.equal(items.length, 2);
    assert.equal(Number(items.find((i) => i.description === 'Serum Uric Acid').unit_price), 950);
    await admin.put(`/lab-tests/${testId}`, { name: 'Serum Uric Acid', sampleType: 'Blood', unit: 'mg/dL', normalMin: 3.5, normalMax: 7.0, price: 1200 });
    const again = (await billFor(visit.visitId)).find((i) => i.description === 'Serum Uric Acid');
    assert.equal(Number(again.unit_price), 950, 'a later price change does not alter the bill');
  });

  it('TC-LB-03 laboratory staff see the queue of pending requests [LB-03]', async () => {
    const q = await lab.get('/lab-requests?status=Requested');
    assert.ok(q.data.some((x) => x.request_id === labReq.request_id));
  });

  it('TC-LB-04 sample collection records the time and a unique sample ID S-YYYYMMDD-NNN [LB-04, BR-01]', async () => {
    assert.equal((await lab.post(`/lab-requests/${labReq.request_id}/results`, { results: [{ resultId: 1, value: '1' }] })).status, 409, 'results need a sample first');
    const r = await lab.patch(`/lab-requests/${labReq.request_id}/sample`);
    assert.equal(r.status, 200);
    assert.match(r.data.sample_code, new RegExp(`^S-${today().replace(/-/g, '')}-\\d{3}$`));
    assert.ok(r.data.collected_at);
    assert.equal(r.data.status, 'SampleCollected');
    assert.equal((await lab.patch(`/lab-requests/${labReq.request_id}/sample`)).status, 409, 'collected once');
  });

  it('TC-LB-05 results are entered with unit and normal range; values outside it are flagged; status moves to In progress then Completed [LB-05, LB-07]', async () => {
    const r0 = (await lab.get(`/lab-requests/${labReq.request_id}`)).data;
    const creat = r0.results.find((x) => x.test_name === 'Serum Uric Acid');
    const other = r0.results.find((x) => x.test_name !== 'Serum Uric Acid');
    const r1 = await lab.post(`/lab-requests/${labReq.request_id}/results`, { results: [{ resultId: creat.result_id, value: '8.4' }] });
    assert.equal(r1.data.status, 'InProgress');
    const c = r1.data.results.find((x) => x.result_id === creat.result_id);
    assert.equal(c.unit, 'mg/dL');
    assert.equal(Number(c.normal_max), 7);
    assert.equal(c.is_abnormal, 1);
    const r2 = await lab.post(`/lab-requests/${labReq.request_id}/results`, { results: [{ resultId: other.result_id, value: '13.5' }] });
    assert.equal(r2.data.status, 'Completed');
    assert.ok(r2.data.completed_at);
    assert.equal((await lab.post(`/lab-requests/${labReq.request_id}/results`, { results: [{ resultId: other.result_id, value: '1' }] })).status, 409, 'completed results are locked');
  });

  it('TC-LB-06 the printable report has the patient, sample ID, every result and its range [LB-08]', async () => {
    const r = (await doc.get(`/lab-requests/${labReq.request_id}`)).data;
    assert.ok(r.patient_code && r.sample_code && r.doctor_name);
    assert.ok(r.results.every((x) => x.result_value !== null && 'normal_min' in x));
  });

  it('TC-LB-07 completed results show in the patient record and on the requesting doctor\'s dashboard [LB-09]', async () => {
    const v = (await doc.get(`/visits/${visit.visitId}`)).data;
    assert.equal(v.labRequests.find((x) => x.request_id === labReq.request_id).status, 'Completed');
    const d = (await doc.get('/dashboard')).data;
    const item = d.labResultsReady.find((x) => x.request_id === labReq.request_id);
    assert.ok(item, 'listed under Lab results ready');
    assert.equal(Number(item.abnormal), 1);
    assert.equal((await doc2.get('/dashboard')).data.labResultsReady.length, 0, 'another doctor does not see it');
  });
});

describe('Completing and amending a visit', () => {
  it('TC-MR-10 a completed visit is locked; corrections are amendments with a reason, kept in the audit log [MR-08, BR-12]', async () => {
    assert.equal((await doc.patch(`/visits/${visit.visitId}/complete`)).status, 200);
    assert.equal((await doc.put(`/visits/${visit.visitId}/notes`, { diagnosis: 'Dengue fever' })).status, 409);
    assert.equal((await doc.post(`/visits/${visit.visitId}/amendments`, { field: 'diagnosis', value: 'Dengue fever' })).status, 400, 'reason required');
    const r = await doc.post(`/visits/${visit.visitId}/amendments`, { field: 'diagnosis', value: 'Dengue fever', reason: 'NS1 antigen positive on follow-up' });
    assert.equal(r.status, 200);
    const v = (await doc.get(`/visits/${visit.visitId}`)).data;
    assert.equal(v.diagnosis, 'Dengue fever');
    const nv = v.amendments[0].new_values;
    assert.equal((typeof nv === 'string' ? JSON.parse(nv) : nv).amendment_reason, 'NS1 antigen positive on follow-up');
    assert.equal((await doc2.post(`/visits/${visit.visitId}/amendments`, { field: 'diagnosis', value: 'x', reason: 'not mine' })).status, 403);
  });

  it('TC-MR-11 the treatment history lists visits newest first [MR-06]', async () => {
    await openVisit(2);
    const h = (await doc.get('/patients/2/history')).data.filter((x) => x.type === 'Visit');
    assert.ok(h.length >= 2);
    assert.ok(h[0].event_at >= h[1].event_at);
  });
});
