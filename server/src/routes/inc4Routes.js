// Routes for Increment 4. Pharmacy: Pharmacist (Admin manages the catalogue too). Billing: Accountant and Admin;
// Receptionist may view bills (HMS-03 section 3).
const express = require('express');
const auth = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const v = require('../validators/inc4Validators');
const { pharmacy, bills } = require('../controllers/inc4Controllers');
const h = require('../utils/asyncHandler');

const ID = '/:id(\\d+)';

const ph = express.Router();
ph.use(auth);
const STOCK = ['Pharmacist', 'Admin'];
ph.get('/medicines', authorize(...STOCK), validate(v.medicineQuery, 'query'), h(pharmacy.list));
ph.get(`/medicines${ID}`, authorize(...STOCK), h(pharmacy.get));
ph.post('/medicines', authorize(...STOCK), validate(v.medicine), h(pharmacy.create));
ph.put(`/medicines${ID}`, authorize(...STOCK), validate(v.medicine), h(pharmacy.update));
ph.post(`/medicines${ID}/batches`, authorize('Pharmacist'), validate(v.batch), h(pharmacy.receive));
ph.post(`/batches${ID}/adjustments`, authorize('Pharmacist'), validate(v.adjustment), h(pharmacy.adjust));
ph.get('/prescriptions', authorize('Pharmacist'), validate(v.prescriptionQuery, 'query'), h(pharmacy.queue));
ph.get(`/prescriptions${ID}`, authorize('Pharmacist'), h(pharmacy.prescription));
ph.post(`/prescriptions${ID}/dispense`, authorize('Pharmacist'), validate(v.dispense), h(pharmacy.dispense));
ph.get('/alerts', authorize(...STOCK), h(pharmacy.alerts));

const bl = express.Router();
bl.use(auth);
const MONEY = ['Accountant', 'Admin'];
bl.get('/', authorize(...MONEY, 'Receptionist'), validate(v.billQuery, 'query'), h(bills.list));
bl.get(ID, authorize(...MONEY, 'Receptionist'), h(bills.get));
bl.post(`${ID}/items`, authorize(...MONEY), validate(v.billItem), h(bills.addItem));
bl.put(`${ID}/discount`, authorize(...MONEY), validate(v.discount), h(bills.discount));
bl.post(`${ID}/invoice`, authorize(...MONEY), h(bills.invoice));
bl.post(`${ID}/payments`, authorize(...MONEY), validate(v.payment), h(bills.pay));
bl.patch(`${ID}/cancel`, authorize('Admin'), validate(v.cancel), h(bills.cancel));
bl.get(`/payments${ID}`, authorize(...MONEY), h(bills.receipt));

module.exports = { ph, bl };
