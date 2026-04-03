// server/routes/authRoutes.js

'use strict';

const router = require('express').Router();
const auth   = require('../controllers/authController');
const guard  = require('../middleware/authGuard');

// Public routes
router.post('/register', auth.register);
router.post('/login',    auth.login);

// Protected route
router.get('/me', guard, auth.me);

module.exports = router;