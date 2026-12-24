const router = require('express').Router();
const auth = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const v = require('../validators/userValidators');
const c = require('../controllers/auditController');
const h = require('../utils/asyncHandler');

// Read-only by design (NFR-09): there is no POST, PUT or DELETE route for audit logs.
router.get('/', auth, authorize('Admin'), validate(v.auditQuery, 'query'), h(c.list));

module.exports = router;
