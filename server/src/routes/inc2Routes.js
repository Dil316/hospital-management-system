// Routes for Increment 2. Roles follow the permission matrix in HMS-03 section 3.
const express = require('express');
const auth = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const upload = require('../middleware/upload');
const v = require('../validators/inc2Validators');
const { departments, doctors, patients, appointments } = require('../controllers/inc2Controllers');
const h = require('../utils/asyncHandler');

const ALL = ['Admin', 'Doctor', 'Nurse', 'Receptionist', 'LabStaff', 'Pharmacist', 'Accountant'];
const ID = '/:id(\\d+)';

// Departments: everyone can read the list (needed for booking); only Admin changes it.
const dep = express.Router();
dep.use(auth);
dep.get('/', authorize(...ALL), h(departments.list));
dep.post('/', authorize('Admin'), validate(v.department), h(departments.create));
dep.put(ID, authorize('Admin'), validate(v.department), h(departments.update));

// Doctors: Admin manages; booking staff and clinicians read; slots for booking.
const doc = express.Router();
doc.use(auth);
const READ_DOCTORS = ['Admin', 'Receptionist', 'Doctor', 'Nurse'];
doc.get('/', authorize(...READ_DOCTORS), validate(v.doctorQuery, 'query'), h(doctors.list));
doc.get('/me', authorize('Doctor'), h(doctors.me));
doc.get(ID, authorize(...READ_DOCTORS), h(doctors.get));
doc.get(`${ID}/slots`, authorize('Admin', 'Receptionist', 'Doctor', 'Nurse'), validate(v.slotsQuery, 'query'), h(doctors.slots));
doc.post('/', authorize('Admin'), validate(v.createDoctor), h(doctors.create));
doc.put(ID, authorize('Admin'), validate(v.updateDoctor), h(doctors.update));
doc.patch(`${ID}/status`, authorize('Admin'), validate(v.status), h(doctors.setStatus));
doc.put(`${ID}/schedule`, authorize('Admin'), validate(v.schedule), h(doctors.setSchedule));
doc.post(`${ID}/leaves`, authorize('Admin'), validate(v.leave), h(doctors.addLeave));
doc.delete(`${ID}/leaves/:leaveId(\\d+)`, authorize('Admin'), h(doctors.deleteLeave));

// Patients: all roles read (HMS-03 matrix); Admin and Receptionist write.
const pat = express.Router();
pat.use(auth);
const WRITE_PATIENTS = ['Admin', 'Receptionist'];
const DOCS = ['Admin', 'Receptionist', 'Doctor', 'Nurse'];
pat.get('/', authorize(...ALL), validate(v.patientQuery, 'query'), h(patients.list));
pat.get(ID, authorize(...ALL), h(patients.get));
pat.get(`${ID}/history`, authorize(...ALL), h(patients.history));
pat.post('/', authorize(...WRITE_PATIENTS), validate(v.patient), h(patients.create));
pat.put(ID, authorize(...WRITE_PATIENTS), validate(v.patient), h(patients.update));
pat.patch(`${ID}/status`, authorize(...WRITE_PATIENTS), validate(v.status), h(patients.setStatus));
pat.get(`${ID}/documents`, authorize(...DOCS), h(patients.documents));
pat.post(`${ID}/documents`, authorize(...DOCS), upload, h(patients.upload));
pat.get(`${ID}/documents/:documentId(\\d+)`, authorize(...DOCS), h(patients.download));

// Appointments: reception books; doctors see their own queue; nurses check in.
const appt = express.Router();
appt.use(auth);
const BOOK = ['Admin', 'Receptionist'];
const VIEW = ['Admin', 'Receptionist', 'Doctor', 'Nurse'];
appt.get('/', authorize(...VIEW), validate(v.apptQuery, 'query'), h(appointments.list));
appt.get('/week', authorize(...VIEW), validate(v.weekQuery, 'query'), h(appointments.week));
appt.get(ID, authorize(...VIEW), h(appointments.get));
appt.post('/', authorize(...BOOK), validate(v.book), h(appointments.book));
appt.post('/walk-in', authorize(...BOOK), validate(v.walkIn), h(appointments.walkIn));
appt.patch(`${ID}/status`, authorize(...VIEW), validate(v.apptStatus), h(appointments.status));
appt.put(`${ID}/reschedule`, authorize(...BOOK), validate(v.reschedule), h(appointments.reschedule));

module.exports = { dep, doc, pat, appt };
