// Routes for Increment 5: wards and admissions (IP), staff (SM, Admin only), reports (RP) and the dashboard (DB).
const express = require('express');
const auth = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const v = require('../validators/inc5Validators');
const { wards, admissions, staff, reports } = require('../controllers/inc5Controllers');
const h = require('../utils/asyncHandler');

const ID = '/:id(\\d+)';
const WARD_READ = ['Admin', 'Doctor', 'Nurse', 'Receptionist'];

const wd = express.Router();
wd.use(auth);
wd.get('/', authorize(...WARD_READ), h(wards.list));
wd.get('/available-beds', authorize(...WARD_READ), h(wards.availableBeds));
wd.get(ID, authorize(...WARD_READ), h(wards.get));
wd.post('/', authorize('Admin'), validate(v.ward), h(wards.create));
wd.put(ID, authorize('Admin'), validate(v.ward), h(wards.update));
wd.post(`${ID}/beds`, authorize('Admin'), validate(v.bed), h(wards.addBed));
wd.patch(`/beds${ID}/status`, authorize('Admin'), validate(v.bedStatus), h(wards.bedStatus));

const ad = express.Router();
ad.use(auth);
ad.get('/', authorize(...WARD_READ, 'Accountant'), validate(v.admissionQuery, 'query'), h(admissions.list));
ad.get(ID, authorize(...WARD_READ, 'Accountant'), h(admissions.get));
ad.post('/', authorize('Admin', 'Receptionist', 'Doctor', 'Nurse'), validate(v.admit), h(admissions.admit));
ad.post(`${ID}/charges`, authorize(...WARD_READ, 'Accountant'), h(admissions.charges));
ad.post(`${ID}/discharge`, authorize('Admin', 'Doctor'), validate(v.discharge), h(admissions.discharge));

const st = express.Router();
st.use(auth, authorize('Admin'));
st.get('/employees', validate(v.employeeQuery, 'query'), h(staff.list));
st.get('/employees/linkable-users', h(staff.users));
st.get(`/employees${ID}`, h(staff.get));
st.post('/employees', validate(v.employee), h(staff.create));
st.put(`/employees${ID}`, validate(v.employee), h(staff.update));
st.patch(`/employees${ID}/status`, validate(v.status), h(staff.status));
st.get('/attendance', h(staff.attendance));
st.put('/attendance', validate(v.attendance), h(staff.saveAttendance));
st.get('/leaves', validate(v.leaveQuery, 'query'), h(staff.leaves));
st.post('/leaves', validate(v.leave), h(staff.createLeave));
st.patch(`/leaves${ID}`, validate(v.leaveDecision), h(staff.decideLeave));

const rp = express.Router();
rp.use(auth);
rp.get('/', h(reports.available));
rp.get('/:type([a-z]+)', validate(v.report, 'query'), h(reports.run));

const db = express.Router();
db.use(auth);
db.get('/', h(reports.dashboard));

module.exports = { wd, ad, st, rp, db };
