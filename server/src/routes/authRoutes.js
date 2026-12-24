const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const v = require('../validators/userValidators');
const c = require('../controllers/authController');
const h = require('../utils/asyncHandler');

// NFR-08: at most 10 login attempts per minute per IP.
const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Please wait a minute.' },
});

router.post('/login', loginLimiter, validate(v.login), h(c.login));
router.post('/logout', (req, res, next) => auth(req, res, () => next()), h(c.logout)); // logs out even if expired
router.get('/me', auth, c.me);
router.put('/password', auth, validate(v.changePassword), h(c.changePassword));

module.exports = router;
