const llmService = require('../services/llmService');
const { checkRedFlags } = require('../services/triage/redFlags');
const { cleanText } = require('../services/triage/safetyFilter');

// Emergency reply built from the red-flag rules — the AI is not consulted.
function emergencyChatReply(flags) {
  const emergencies = flags.matches.filter((m) => m.level === 'emergency');
  const crisis = emergencies.some((m) => m.crisis);
  const steps = [...new Set(emergencies.flatMap((m) => m.first_aid || []))].slice(0, 4);
  const header = crisis
    ? '💙 **Please reach out for support right now**\n\nYou do not have to face this alone. Call **Tele-MANAS on 14416** (free, confidential, 24x7) or **112**.'
    : `🚨 **This may be an emergency — ${emergencies[0].label}**\n\nCall **108** (ambulance) or **112** now.`;
  return {
    reply: `${header}\n\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\n*ArogyaConnect cannot replace emergency services.*`,
    triage_level: 'EMERGENCY',
    red_flag: true,
    condition_code: emergencies[0].condition,
    suggested_actions: [
      { label: 'Find emergency hospitals', path: '/hospitals' },
      { label: 'Open Symptom Checker', path: '/symptom-checker' }
    ],
    follow_ups: []
  };
}

const handleChatMessage = async (req, res) => {
  try {
    const { message, history } = req.body;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Message text is required.' });
    }
    const text = message.trim().slice(0, 2000);

    // 1. Red-flag rules run before the AI.
    const flags = checkRedFlags(text);
    if (flags.level === 'emergency') {
      return res.status(200).json({ success: true, ...emergencyChatReply(flags) });
    }

    // 2. AI reply, then remove any diagnosis-like sentences.
    const response = await llmService.generateChatResponse(text, history || []);
    const cleaned = cleanText(response.reply);
    if (cleaned.text) response.reply = cleaned.text;
    if (flags.level === 'urgent' && response.triage_level === 'NORMAL') response.triage_level = 'ELEVATED';

    return res.status(200).json({
      success: true,
      ...response
    });
  } catch (err) {
    console.error('Chatbot Controller Error:', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to process chat message.',
      reply: 'Sorry, something went wrong. Please try again. If this is urgent, call 108 or 112.',
      triage_level: 'NORMAL',
      suggested_actions: [
        { label: 'Find Nearby Hospitals', path: '/hospitals' },
        { label: 'Compare Hospitals', path: '/compare-hospitals' }
      ]
    });
  }
};

const getChatStarters = (req, res) => {
  const starters = [
    {
      category: '1. Basic Triage Support',
      icon: 'stethoscope',
      title: 'Check Symptoms',
      prompt: 'I have a mild fever, body ache, and sore throat for 2 days. What should I do?'
    },
    {
      category: '2. Hospital Navigation',
      icon: 'hospital',
      title: 'Find Hospitals with ICU',
      prompt: 'How do I find a Pune hospital with an ICU and 24x7 emergency?'
    },
    {
      category: '3. Appointment Guidance',
      icon: 'calendar',
      title: 'Book an Appointment',
      prompt: 'How do I book an appointment with a specialist on ArogyaConnect?'
    },
    {
      category: '4. Health Recommendations',
      icon: 'heart-pulse',
      title: 'Preventive Health Tips',
      prompt: 'What are essential preventive health habits and daily hydration tips?'
    },
    {
      category: '5. FAQ Automation',
      icon: 'help-circle',
      title: 'PM-JAY & CGHS Hospitals',
      prompt: 'How can I find hospitals that accept Ayushman Bharat PM-JAY or CGHS?'
    }
  ];

  return res.status(200).json({ starters });
};

module.exports = {
  handleChatMessage,
  getChatStarters
};
