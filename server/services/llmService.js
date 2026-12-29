const path = require('path');
const Groq = require('groq-sdk');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY
});

// Active models with automatic fallback support. LLM_MODELS (comma-separated)
// overrides the list — the evaluation uses it to pin ONE model so results are
// not mixed across models when a daily limit is reached.
const MODELS = process.env.LLM_MODELS
    ? process.env.LLM_MODELS.split(',').map((m) => m.trim()).filter(Boolean)
    : [
        'openai/gpt-oss-120b',
        'openai/gpt-oss-20b',
        'qwen/qwen3.8-27b'
    ];

/**
 * Creates chat completion with fallback across available models
 */
async function createChatCompletionWithFallback(options) {
    let lastError = null;
    for (const model of MODELS) {
        try {
            const response = await groq.chat.completions.create({
                ...options,
                model
            });
            return response;
        } catch (err) {
            console.warn(`Groq completion attempt with model '${model}' failed:`, err.message);
            lastError = err;
        }
    }
    throw lastError || new Error('All LLM models failed.');
}

/**
 * Extracts structured search parameters from a natural language hospital search query.
 * @param {string} query - Natural language search query.
 * @returns {Promise<Object>} JSON containing extracted parameters.
 */
async function extractHospitalQuery(query) {
    const prompt = `Extract hospital search parameters from the following user query.

User Query: "${query}"

You must respond in valid JSON format containing exactly these keys:
- "location": (string or null) The city, neighborhood, or area mentioned. Null if not mentioned.
- "specialty": (string or null) The requested medical specialty or department mentioned. Null if not mentioned.
- "facilities": (array of strings) Any specific facilities requested (e.g., ["ICU", "24/7 Emergency"]). Empty array if none.
- "intent": (string) The core intent or summary of the request.`;

    try {
        const chatCompletion = await createChatCompletionWithFallback({
            messages: [
                { role: "system", content: "You are an intelligent query parsing assistant that strictly outputs JSON only. Do not wrap JSON in markdown blocks or include any other text." },
                { role: "user", content: prompt }
            ],
            temperature: 0.1,
            response_format: { type: 'json_object' },
        });

        const content = chatCompletion.choices[0]?.message?.content;
        return JSON.parse(content);
    } catch (error) {
        console.error("Error in extractHospitalQuery:", error);
        throw new Error("Failed to extract query parameters using LLM: " + error.message);
    }
}

// What the app can honestly claim. Kept in one place so the chatbot never
// promises features that do not exist (no live wait times, no insurance desks).
const PLATFORM_FACTS = `ArogyaConnect facts (use only these when answering questions about the platform):
- Covers about 920 hospitals in Pune District, built from public sources: OpenStreetMap, CGHS, the National Hospital Directory, NABH and PM-JAY.
- Shows which hospitals accept CGHS or PM-JAY (Ayushman Bharat), and which are NABH-accredited, where that information is public.
- Shows each hospital's facilities and specialties with their source; some are marked "inferred". Many hospitals have no published facility data.
- Booking an appointment request on ArogyaConnect is free. Bookings appear on the Dashboard and a confirmation email is sent.
- ArogyaConnect does NOT have live wait times, live bed availability, prices, or insurance (TPA) desk information.
- The Symptom Checker (/symptom-checker) tells a person how urgently to seek care and which specialty fits. It never diagnoses.`;

/**
 * Fallback response if the LLM is unreachable. Emergencies never reach here —
 * the red-flag rules in chatbotController handle them first.
 */
function getLocalFallbackChatResponse(message) {
    const m = (message || '').toLowerCase();

    if (/fever|cough|cold|headache|stomach|vomit|pain|ache|rash|dizz/.test(m)) {
        return {
            reply: `### 🩺 Let's check how urgent this is\n\nI can't give a full answer right now, so I'm being cautious:\n\n- Use the **Symptom Checker** for an urgency level and the right specialty.\n- If you feel worse, have severe pain, trouble breathing, or chest pain, **call 108 or 112**.\n\n*ArogyaConnect gives guidance on how urgently to seek care. It is not a diagnosis.*`,
            triage_level: 'ELEVATED',
            suggested_actions: [
                { label: 'Open Symptom Checker', path: '/symptom-checker' },
                { label: 'Find Hospitals', path: '/hospitals' }
            ],
            follow_ups: ['How long have you had these symptoms?', 'Which hospitals near me have emergency care?']
        };
    }

    if (/hospital|icu|emergency|near me|clinic|nabh|cghs|pm-?jay|ayushman/.test(m)) {
        return {
            reply: `### 🏥 Finding the right hospital\n\nArogyaConnect lists about **920 Pune hospitals** from public sources. For each one you can see:\n\n- Facilities and specialties, with where that information came from\n- Whether it is **NABH-accredited** and accepts **CGHS** or **PM-JAY**\n\nWe do not show live wait times or bed availability, because hospitals do not publish them.`,
            triage_level: 'NORMAL',
            suggested_actions: [
                { label: 'Find Hospitals', path: '/hospitals' },
                { label: 'Compare Hospitals', path: '/compare-hospitals' }
            ],
            follow_ups: ['Which hospitals accept PM-JAY?', 'How do I book an appointment?']
        };
    }

    if (/appointment|book|schedule|doctor|slot/.test(m)) {
        return {
            reply: `### 📅 Booking an appointment\n\n1. Open **Hospitals** and choose a hospital.\n2. Click **Book Visit** and pick a date and time.\n3. Add a short note about your symptoms and confirm.\n\nYou'll see the booking on your **Dashboard** and receive a confirmation email. Booking on ArogyaConnect is free.`,
            triage_level: 'NORMAL',
            suggested_actions: [
                { label: 'Find Hospitals', path: '/hospitals' },
                { label: 'My Dashboard', path: '/dashboard' }
            ],
            follow_ups: ['Which specialty should I book?', 'Check my symptoms first']
        };
    }

    return {
        reply: `Hello! I'm the **ArogyaConnect assistant**. I can help you:\n\n1. 🩺 Work out **how urgently** to seek care and **which specialty** fits\n2. 🏥 Find **Pune hospitals** with the facilities you need\n3. 📅 **Book** an appointment\n\nIn an emergency, call **108** or **112**.`,
        triage_level: 'NORMAL',
        suggested_actions: [
            { label: 'Check Symptoms', path: '/symptom-checker' },
            { label: 'Find Hospitals', path: '/hospitals' }
        ],
        follow_ups: ['I want to check my symptoms', 'Find a hospital with an ICU']
    };
}

/**
 * Conversational assistant for navigation, booking and platform questions.
 * Symptom questions are answered with urgency + specialty only (no diagnoses).
 * Emergencies are caught by red-flag rules BEFORE this is called.
 */
async function generateChatResponse(userMessage, conversationHistory = []) {
    const systemPrompt = `You are the ArogyaConnect assistant, a calm and careful healthcare navigation helper for people in Pune, India.

What you do:
1. Symptoms: say how urgently to seek care (emergency / today / within a few days / self-care) and which specialty fits. Suggest the Symptom Checker (/symptom-checker) for a full check.
2. Hospitals: help people find suitable Pune hospitals on the Hospitals (/hospitals) and Compare (/compare-hospitals) pages.
3. Booking: explain how to book and where to see bookings (/dashboard).
4. General wellness: brief, safe, widely accepted advice only.

Safety rules (never break these):
- NEVER name a disease, condition or diagnosis. Never say "you may have", "this could be" or "sounds like".
- If anything sounds serious, tell the person to call 108 or 112.
- When unsure, recommend seeing a doctor.
- Never invent features, numbers or hospital details.

${PLATFORM_FACTS}

Write short, friendly GitHub-style Markdown suitable for a phone screen. End symptom answers with: "This is guidance, not a diagnosis."

Return ONLY valid JSON:
{
  "reply": "Markdown reply",
  "triage_level": "EMERGENCY" | "ELEVATED" | "NORMAL",
  "suggested_actions": [ { "label": "Button text", "path": "/hospitals" | "/compare-hospitals" | "/symptom-checker" | "/dashboard" } ],
  "follow_ups": ["Short follow-up question", "..."]
}`;

    const messages = [{ role: 'system', content: systemPrompt }];

    // Include recent history (up to last 6 messages)
    if (Array.isArray(conversationHistory)) {
        for (const item of conversationHistory.slice(-6)) {
            if (item.role && item.content) {
                messages.push({
                    role: item.role === 'assistant' ? 'assistant' : 'user',
                    content: String(item.content).slice(0, 2000)
                });
            }
        }
    }
    messages.push({ role: 'user', content: userMessage });

    try {
        const chatCompletion = await createChatCompletionWithFallback({
            messages,
            temperature: 0.3,
            response_format: { type: 'json_object' }
        });

        const parsed = JSON.parse(chatCompletion.choices[0]?.message?.content || '{}');
        const allowedPaths = new Set(['/hospitals', '/compare-hospitals', '/symptom-checker', '/dashboard']);

        return {
            reply: parsed.reply || "I can help you check how urgent your symptoms are, find Pune hospitals, and book appointments.",
            triage_level: ['EMERGENCY', 'ELEVATED', 'NORMAL'].includes(parsed.triage_level) ? parsed.triage_level : 'NORMAL',
            suggested_actions: (Array.isArray(parsed.suggested_actions) ? parsed.suggested_actions : [])
                .filter((a) => a && allowedPaths.has(a.path))
                .slice(0, 3),
            follow_ups: Array.isArray(parsed.follow_ups) ? parsed.follow_ups.slice(0, 3) : []
        };
    } catch (err) {
        console.warn('Groq LLM call failed, using local fallback:', err.message);
        return getLocalFallbackChatResponse(userMessage);
    }
}

module.exports = {
    createChatCompletionWithFallback,
    extractHospitalQuery,
    generateChatResponse
};
