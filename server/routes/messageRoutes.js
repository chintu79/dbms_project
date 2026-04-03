// server/routes/messageRoutes.js

'use strict';

const router = require('express').Router({ mergeParams: true });
const mc     = require('../controllers/messageController');
const guard  = require('../middleware/authGuard');

router.use(guard);

// Both routes are scoped to /api/groups/:id/messages
router.get('/',  mc.getMessages);   // fetch history (paginated)
router.post('/', mc.sendMessage);   // send a message

module.exports = router;