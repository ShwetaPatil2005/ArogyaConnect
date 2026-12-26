const express = require('express');
const router = express.Router();
const symptomsController = require('../controllers/symptomsController');

// Safe triage: red-flag rules -> AI (urgency + specialty, no diagnosis) -> safety filter.
// Mounted at both /api/triage and /api/symptoms.
router.post('/', symptomsController.analyzeSymptoms);

module.exports = router;
