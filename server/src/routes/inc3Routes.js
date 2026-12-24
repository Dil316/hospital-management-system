// Routes for Increment 3. Clinical records: doctors and nurses only (MR-10); the service also checks the doctor owns the visit.
const express = require('express');
const auth = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const v = require('../validators/inc3Validators');
const { visits, lab, medicines } = require('../controllers/inc3Controllers');
const h = require('../utils/asyncHandler');

const ID = '/:id(\\d+)';
const CLINICAL = ['Doctor', 'Nurse'];

const vis = express.Router();
vis.use(auth, authorize(...CLINICAL));
vis.get('/queue', validate(v.queueQuery, 'query'), h(visits.queue));
vis.post('/', validate(v.openVisit), h(visits.open));
vis.get(ID, h(visits.get));
vis.put(`${ID}/notes`, authorize('Doctor'), validate(v.notes), h(visits.notes));
vis.post(`${ID}/vitals`, validate(v.vitals), h(visits.vitals));
vis.post(`${ID}/prescriptions`, authorize('Doctor'), validate(v.prescription), h(visits.prescribe));
vis.delete(`${ID}/prescriptions/:prescriptionId(\\d+)`, authorize('Doctor'), h(visits.deletePrescription));
vis.post(`${ID}/lab-requests`, authorize('Doctor'), validate(v.labRequest), h(visits.lab));
vis.patch(`${ID}/complete`, authorize('Doctor'), h(visits.complete));
vis.post(`${ID}/amendments`, authorize('Doctor'), validate(v.amend), h(visits.amend));

const tests = express.Router();
tests.use(auth);
tests.get('/', authorize('Admin', 'Doctor', 'Nurse', 'LabStaff'), h(lab.tests));
tests.post('/', authorize('Admin'), validate(v.labTest), h(lab.createTest));
tests.put(ID, authorize('Admin'), validate(v.labTest), h(lab.updateTest));

const reqs = express.Router();
reqs.use(auth, authorize('LabStaff', 'Doctor', 'Nurse', 'Admin'));
reqs.get('/', validate(v.labQuery, 'query'), h(lab.list));
reqs.get(ID, h(lab.get));
reqs.patch(`${ID}/sample`, authorize('LabStaff'), h(lab.collect));
reqs.post(`${ID}/results`, authorize('LabStaff'), validate(v.results), h(lab.results));

const med = express.Router();
med.get('/', auth, authorize('Doctor', 'Pharmacist', 'Admin'), validate(v.medicineQuery, 'query'), h(medicines.search));

module.exports = { vis, tests, reqs, med };
