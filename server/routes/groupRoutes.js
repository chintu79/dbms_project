// server/routes/groupRoutes.js

'use strict';

const router = require('express').Router();
const gc     = require('../controllers/groupController');
const guard  = require('../middleware/authGuard');

// All group routes require a valid JWT
router.use(guard);

router.get('/',        gc.getAll);    // list all groups
router.get('/mine',    gc.getMine);   // my joined groups
router.post('/',       gc.create);    // create group
router.get('/:id',     gc.getOne);    // single group detail
router.post('/:id/join',  gc.join);   // join (enforces max limit)
router.post('/:id/leave', gc.leave);  // leave

module.exports = router;