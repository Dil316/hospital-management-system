// All API routes under /api/v1 (HMS-05 section 4). New modules are added here each build day.
const router = require('express').Router();

router.get('/health', (req, res) => res.json({ success: true, data: { status: 'ok' } }));
router.use('/auth', require('./authRoutes'));
router.use('/users', require('./userRoutes'));
router.use('/audit-logs', require('./auditRoutes'));

// Increment 2
const inc2 = require('./inc2Routes');
router.use('/departments', inc2.dep);
router.use('/doctors', inc2.doc);
router.use('/patients', inc2.pat);
router.use('/appointments', inc2.appt);

// Increment 3
const inc3 = require('./inc3Routes');
router.use('/visits', inc3.vis);
router.use('/lab-tests', inc3.tests);
router.use('/lab-requests', inc3.reqs);
router.use('/medicines', inc3.med);

// Increment 4
const inc4 = require('./inc4Routes');
router.use('/pharmacy', inc4.ph);
router.use('/bills', inc4.bl);

// Increment 5
const inc5 = require('./inc5Routes');
router.use('/wards', inc5.wd);
router.use('/admissions', inc5.ad);
router.use('/staff', inc5.st);
router.use('/reports', inc5.rp);
router.use('/dashboard', inc5.db);

module.exports = router;
