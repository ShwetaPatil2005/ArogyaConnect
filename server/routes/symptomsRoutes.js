const express = require('express');
const router = express.Router();
const symptomsController = require('../controllers/symptomsController');

// Safe triage: red-flag rules -> AI (urgency + specialty, no diagnosis) -> safety filter.
// Mounted at both /api/triage and /api/symptoms.
router.post('/', symptomsController.analyzeSymptoms);

// GET /api/triage/first-aid -> first-aid steps per emergency condition (Emergency Mode)
router.get('/first-aid', (req, res) => {
  const { firstAidGuide } = require('../services/triage/redFlags');
  const { getSource } = require('../services/triage/knowledgeBase');
  const guide = firstAidGuide();
  for (const g of Object.values(guide)) g.source = getSource(g.source);
  res.status(200).json(guide);
});

module.exports = router;
