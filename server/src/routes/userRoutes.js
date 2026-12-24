const router = require('express').Router();
const auth = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const v = require('../validators/userValidators');
const c = require('../controllers/userController');
const h = require('../utils/asyncHandler');

router.use(auth, authorize('Admin'));   // HMS-03 section 3: user management is Admin only

router.get('/', validate(v.listQuery, 'query'), h(c.list));
router.get('/roles', h(c.roles));
router.get('/:id(\\d+)', h(c.get));
router.post('/', validate(v.createUser), h(c.create));
router.put('/:id(\\d+)', validate(v.updateUser), h(c.update));
router.patch('/:id(\\d+)/status', validate(v.setStatus), h(c.setStatus));
router.put('/:id(\\d+)/reset-password', validate(v.resetPassword), h(c.resetPassword));

module.exports = router;
