const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authLimiter } = require('../middleware/rateLimiter');
const { registerRules, loginRules } = require('../middleware/validate');

// Apply strict rate limiting to login and registration endpoints
router.post('/register', authLimiter, registerRules, authController.register);
router.post('/login', authLimiter, loginRules, authController.login);
router.post('/logout', authController.logout);

module.exports = router;