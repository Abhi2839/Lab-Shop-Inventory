const express = require('express');
const { getDashboard } = require('../controllers/dashboardController');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

router.get('/', asyncHandler(getDashboard));

module.exports = router;
