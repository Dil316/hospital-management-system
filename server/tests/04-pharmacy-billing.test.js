// HMS-08 module 4: pharmacy and billing (PH, BL), plus concurrent users (NFR-03).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApi, stopApi, loggedIn, today } = require('./helpers');

let db; let admin; let rec; let doc; let pharm; let acc;
let rx; let billId;

async function visitWithPrescription(patientId, items) {
  const a = await rec.post('/appointments/walk-in', { patientId, doctorId: 1 });
  await rec.patch(`/appointments/${a.data.appointment_id}/status`, { status: 'CheckedIn' });
  const v = await doc.post('/visits', { appointmentId: a.data.appointment_id });
  const p = await doc.post(`/visits/${v.data.visitId}/prescriptions`, { items });
  assert.equal(p.status, 201, p.message);
  const q = await pharm.get('/pharmacy/prescriptions');
  return { visitId: v.data.visitId, prescription: q.data.find((x) => x.visit_id === v.data.visitId) };
}
const onHand = async (batchNo) => (await db.query('SELECT quantity_on_hand AS q FROM medicine_batches WHERE batch_no = ?', [batchNo]))[0][0].q;

before(async () => {
  db = await startApi();
  admin = await loggedIn('admin', 'Admin1234');
  rec = await loggedIn('reception1');
  doc = await loggedIn('dr.perera');
  pharm = await loggedIn('pharm1');
  acc = await loggedIn('acc1');
});
after(() => stopApi(db));

describe('Pharmacy', () => {
  let medId;
  it('TC-PH-01 manages the medicine catalogue: name, generic name, form, strength, price, reorder level [PH-01]', async () => {
    const r = await pharm.post('/pharmacy/medicines', { name: 'Losartan', genericName: 'Losartan potassium', form: 'Tablet', strength: '50 mg', unitPrice: 12.5, reorderLevel: 100 });
    assert.equal(r.status, 201);
    medId = r.data.medicine_id;
    assert.equal((await pharm.put(`/pharmacy/medicines/${medId}`, { name: 'Losartan', genericName: 'Losartan potassium', form: 'Tablet', strength: '50 mg', unitPrice: 13, reorderLevel: 100, isActive: true })).status, 200);
    assert.equal((await pharm.post('/pharmacy/medicines', { name: 'Bad', form: 'Spray', unitPrice: 1, reorderLevel: 1 })).status, 400);
    assert.equal((await acc.post('/pharmacy/medicines', { name: 'No', form: 'Tablet', unitPrice: 1, reorderLevel: 1 })).status, 403);
  });

  it('TC-PH-02 records stock received in batches; an already expired batch is refused [PH-02]', async () => {
    const r = await pharm.post(`/pharmacy/medicines/${medId}/batches`, { batchNo: 'LOS-001', expiryDate: today(400), quantity: 300, unitCost: 8, supplier: 'State Pharmaceuticals' });
    assert.equal(r.status, 201);
    assert.equal((await pharm.post(`/pharmacy/medicines/${medId}/batches`, { batchNo: 'LOS-OLD', expiryDate: today(-1), quantity: 10, unitCost: 8 })).status, 400);
    assert.equal(Number((await pharm.get(`/pharmacy/medicines/${medId}`)).data.on_hand), 300);
  });

  it('TC-PH-03 the pharmacist sees the queue of prescriptions sent by doctors [PH-03]', async () => {
    ({ prescription: rx } = await visitWithPrescription(2, [
      { medicineId: 1, dose: '500 mg', frequency: '3 times a day', durationDays: 20, quantity: 60 },
      { medicineId: medId, dose: '50 mg', frequency: 'Once a day', durationDays: 30, quantity: 30 }]));
    assert.ok(rx, 'in the queue');
    assert.equal(rx.status, 'Pending');
  });

  it('TC-PH-04 dispensing takes stock from the batch that expires first [PH-04, BR-07]', async () => {
    const before1 = await onHand('PCM-2401');
    const before2 = await onHand('PCM-2405');
    const detail = (await pharm.get(`/pharmacy/prescriptions/${rx.prescription_id}`)).data;
    const pcm = detail.items.find((i) => i.medicine_id === 1);
    const r = await pharm.post(`/pharmacy/prescriptions/${rx.prescription_id}/dispense`, { items: [{ itemId: pcm.item_id, quantity: 60 }] });
    assert.equal(r.status, 200, r.message);
    assert.equal(await onHand('PCM-2401'), 0, 'the batch expiring first is used up first');
    assert.equal(await onHand('PCM-2405'), before2 - (60 - before1));
    assert.equal(r.data.status, 'PartiallyDispensed');
  });

  it('TC-PH-05 an expired batch is never dispensed, even if it has stock [PH-05, BR-07]', async () => {
    await db.query("UPDATE medicine_batches SET expiry_date = CURDATE() - INTERVAL 1 DAY WHERE batch_no = 'LOS-001'");
    const detail = (await pharm.get(`/pharmacy/prescriptions/${rx.prescription_id}`)).data;
    const los = detail.items.find((i) => i.medicine_id === medId);
    assert.equal(Number(los.on_hand), 0, 'expired stock does not count as on hand');
    const r = await pharm.post(`/pharmacy/prescriptions/${rx.prescription_id}/dispense`, { items: [{ itemId: los.item_id, quantity: 30 }] });
    assert.equal(r.status, 409);
    assert.equal(await onHand('LOS-001'), 300, 'nothing taken');
    await db.query("UPDATE medicine_batches SET expiry_date = CURDATE() + INTERVAL 400 DAY WHERE batch_no = 'LOS-001'");
  });

  it('TC-PH-06 a dispense either succeeds completely or changes nothing; more than prescribed is refused [PH-04]', async () => {
    const detail = (await pharm.get(`/pharmacy/prescriptions/${rx.prescription_id}`)).data;
    const los = detail.items.find((i) => i.medicine_id === medId);
    const pcm = detail.items.find((i) => i.medicine_id === 1);
    const r = await pharm.post(`/pharmacy/prescriptions/${rx.prescription_id}/dispense`, { items: [{ itemId: los.item_id, quantity: 30 }, { itemId: pcm.item_id, quantity: 1 }] });
    assert.ok([400, 409].includes(r.status), 'Paracetamol is already fully given');
    assert.equal(await onHand('LOS-001'), 300, 'the Losartan line was rolled back too');
    const ok = await pharm.post(`/pharmacy/prescriptions/${rx.prescription_id}/dispense`, { items: [{ itemId: los.item_id, quantity: 30 }] });
    assert.equal(ok.data.status, 'Dispensed');
  });

  it('TC-PH-07 dispensed medicine is charged to the patient\'s bill at the day\'s price [PH-10, BL-01]', async () => {
    const [items] = await db.query(`SELECT bi.item_type, bi.description, bi.quantity, bi.unit_price, b.bill_id FROM bill_items bi JOIN bills b ON b.bill_id = bi.bill_id
      WHERE b.visit_id = ? ORDER BY bi.bill_item_id`, [rx.visit_id]);
    const ph = items.filter((i) => i.item_type === 'Pharmacy');
    assert.equal(ph.reduce((s, i) => s + i.quantity, 0), 90);
    assert.ok(ph.some((i) => Number(i.unit_price) === 13), 'Losartan at its current price');
    assert.equal(new Set(items.map((i) => i.bill_id)).size, 1, 'one bill per visit');
    billId = items[0].bill_id;
  });

  it('TC-PH-08 alerts when stock is at or below the reorder level, and 30 days before a batch expires [PH-07, PH-08]', async () => {
    const a = (await pharm.get('/pharmacy/alerts')).data;
    assert.ok(a.lowStock.some((m) => m.name === 'Amlodipine'), 'Amlodipine 60 on hand, reorder at 200');
    assert.ok(a.expiring.some((b) => b.batch_no === 'CTZ-4410' && b.days_left <= 30));
    assert.ok(!a.expiring.some((b) => b.batch_no === 'PCM-2405'), 'a batch expiring in over 30 days is not listed');
  });
});

describe('Billing', () => {
  it('TC-BL-01 the bill collects consultation, lab and pharmacy charges with a correct subtotal [BL-01]', async () => {
    const b = (await acc.get(`/bills/${billId}`)).data;
    const types = new Set(b.items.map((i) => i.item_type));
    assert.ok(types.has('Consultation') && types.has('Pharmacy'));
    const sum = b.items.reduce((s, i) => s + Number(i.amount), 0);
    assert.equal(Number(b.subtotal), Math.round(sum * 100) / 100);
    assert.equal(b.status, 'Unpaid');
  });

  it('TC-BL-02 a discount needs a reason and cannot exceed the subtotal; the receptionist cannot give one [BL-03, BR-11]', async () => {
    assert.equal((await acc.put(`/bills/${billId}/discount`, { amount: 100 })).status, 400);
    assert.equal((await acc.put(`/bills/${billId}/discount`, { amount: 999999, reason: 'Too much' })).status, 400);
    assert.equal((await rec.put(`/bills/${billId}/discount`, { amount: 100, reason: 'x' })).status, 403);
    const r = await acc.put(`/bills/${billId}/discount`, { amount: 100, reason: 'Senior citizen' });
    assert.equal(Number(r.data.discount), 100);
    const [[log]] = await db.query("SELECT COUNT(*) AS n FROM audit_logs WHERE table_name = 'bills' AND record_id = ? AND new_values LIKE '%Senior citizen%'", [String(billId)]);
    assert.equal(log.n, 1, 'audit-logged');
  });

  it('TC-BL-03 card and bank transfer payments need a reference; a payment cannot exceed the balance [BL-05, BR-10]', async () => {
    assert.equal((await acc.post(`/bills/${billId}/payments`, { amount: 100, method: 'Card' })).status, 400);
    const b = (await acc.get(`/bills/${billId}`)).data;
    assert.equal((await acc.post(`/bills/${billId}/payments`, { amount: Number(b.balance) + 1, method: 'Cash' })).status, 400);
  });

  it('TC-BL-04 a part payment gives the invoice number INV-YYYY-NNNNN, status Partially paid and the balance due [BL-04, BL-06, BL-07]', async () => {
    const r = await acc.post(`/bills/${billId}/payments`, { amount: 1000, method: 'Cash' });
    assert.equal(r.status, 201, r.message);
    assert.match(r.data.bill.invoice_no, new RegExp(`^INV-${today().slice(0, 4)}-\\d{5}$`));
    assert.equal(r.data.bill.status, 'PartiallyPaid');
    assert.equal(Number(r.data.bill.balance), Number(r.data.bill.total) - 1000);
    assert.equal((await acc.post(`/bills/${billId}/items`, { description: 'Dressing', quantity: 1, unitPrice: 200 })).status, 409, 'items freeze once invoiced');
  });

  it('TC-BL-05 the rest paid by card makes it Paid; each payment has a receipt [BL-05, BL-07, BL-08]', async () => {
    const b = (await acc.get(`/bills/${billId}`)).data;
    const r = await acc.post(`/bills/${billId}/payments`, { amount: Number(b.balance), method: 'Card', referenceNo: 'AUTH-77812' });
    assert.equal(r.data.bill.status, 'Paid');
    assert.equal(Number(r.data.bill.balance), 0);
    const rc = (await acc.get(`/bills/payments/${r.data.paymentId}`)).data;
    assert.equal(rc.payment.method, 'Card');
    assert.equal(rc.payment.reference_no, 'AUTH-77812');
    assert.equal(rc.bill.invoice_no, b.invoice_no);
    assert.ok(rc.payment.paid_at);
  });

  it('TC-BL-06 only the administrator cancels, with a reason, and only before payment; bills are never deleted [BL-09, BR-02]', async () => {
    assert.equal((await admin.patch(`/bills/${billId}/cancel`, { reason: 'Error' })).status, 409, 'paid bill');
    const { visitId } = await visitWithPrescription(3, [{ medicineId: 2, dose: '1', frequency: 'Once', durationDays: 1, quantity: 1 }]);
    const [[nb]] = await db.query('SELECT bill_id FROM bills WHERE visit_id = ?', [visitId]);
    assert.equal((await acc.patch(`/bills/${nb.bill_id}/cancel`, { reason: 'x' })).status, 403);
    assert.equal((await admin.patch(`/bills/${nb.bill_id}/cancel`, {})).status, 400);
    const r = await admin.patch(`/bills/${nb.bill_id}/cancel`, { reason: 'Registered against the wrong patient' });
    assert.equal(r.data.status, 'Cancelled');
    assert.equal((await admin.del(`/bills/${nb.bill_id}`)).status, 404, 'no delete endpoint');
    assert.equal((await acc.get(`/bills/${nb.bill_id}`)).data.status, 'Cancelled', 'kept');
  });

  it('TC-BL-07 invoice numbers stay unique when 20 bills are paid at the same moment [BL-04, BR-01]', async () => {
    const ids = [];
    for (let i = 0; i < 20; i += 1) {
      const [res] = await db.query('INSERT INTO bills (patient_id, subtotal) VALUES (1, 500)');
      ids.push(res.insertId);
    }
    const results = await Promise.all(ids.map((id) => acc.post(`/bills/${id}/payments`, { amount: 100, method: 'Cash' })));
    assert.ok(results.every((r) => r.status === 201), results.map((r) => r.status).join(','));
    const nos = results.map((r) => r.data.bill.invoice_no);
    assert.equal(new Set(nos).size, 20);
  });

  it('TC-BL-08 lists outstanding bills with their total [BL-10, Should]', async () => {
    const r = await acc.get('/bills?status=Outstanding');
    assert.ok(r.data.every((b) => ['Unpaid', 'PartiallyPaid'].includes(b.status)));
    assert.ok(Number(r.body.meta.outstanding) > 0);
  });
});

describe('Load', () => {
  it('TC-NFR-01 50 users at once: no errors, and 95% of requests answer within 2 seconds [NFR-01, NFR-03]', async () => {
    const work = [[rec, '/patients?search=a'], [acc, '/bills?status=Outstanding'], [admin, '/dashboard'], [doc, '/patients/1/history'],
      [rec, `/appointments?from=${today()}`]];
    const times = [];
    const results = await Promise.all(Array.from({ length: 50 }, async (_, i) => {
      const t = Date.now();
      const [c, url] = work[i % work.length];
      const r = await c.get(url);
      times.push(Date.now() - t);
      return r.status;
    }));
    assert.ok(results.every((s) => s === 200), results.join(','));
    times.sort((a, b) => a - b);
    assert.ok(times[Math.floor(times.length * 0.95) - 1] < 2000, `95th percentile ${times[Math.floor(times.length * 0.95) - 1]} ms`);
  });
});
