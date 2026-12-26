const { triage } = require('../services/triage/triageService');

// POST /api/triage  (also served at /api/symptoms for older clients)
// body: { symptoms: string, age?: number, sex?: 'male'|'female'|'other', pregnant?: boolean }
const analyzeSymptoms = async (req, res) => {
  try {
    const { symptoms, age, sex, pregnant } = req.body || {};

    if (!symptoms || typeof symptoms !== 'string' || !symptoms.trim()) {
      return res.status(400).json({ error: 'Please describe your symptoms.' });
    }
    if (symptoms.length > 2000) {
      return res.status(400).json({ error: 'Please keep the description under 2000 characters.' });
    }

    const result = await triage(symptoms, { ageYears: age, sex, pregnant });
    return res.status(200).json(result);
  } catch (err) {
    console.error('Triage Error:', err);
    // Fail safe: never leave the person without advice.
    return res.status(500).json({
      error: 'We could not complete the check.',
      urgency: 'soon',
      urgency_label: 'See a doctor soon',
      urgency_advice: 'Please see a doctor. If you feel worse or have severe symptoms, call 108 or 112.',
    });
  }
};

module.exports = {
  analyzeSymptoms
};
