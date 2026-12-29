// Safe triage pipeline:
//
//   1. Red-flag rules (deterministic). An emergency match returns immediately —
//      the AI is never asked.
//   2. Trusted-source retrieval: pick the guidance notes relevant to the text.
//   3. AI triage with a strict JSON contract: urgency + specialty, never a diagnosis.
//   4. Safety: urgency can only go UP to the rules' minimum; diagnosis-like
//      sentences are removed; sources are limited to the retrieved notes.
//   5. Anonymous log to triage_logs (used for the evaluation chapter).
const { createClient } = require('@supabase/supabase-js');
const { checkRedFlags, LEVEL_RANK } = require('./redFlags');
const { retrieve, getSource } = require('./knowledgeBase');
const { cleanText, cleanList } = require('./safetyFilter');
const { createChatCompletionWithFallback } = require('../llmService');

const URGENCY = {
  emergency: { label: 'Emergency', advice: 'Call 108 (ambulance) or 112 now, or go to the nearest emergency department.' },
  urgent: { label: 'See a doctor today', advice: 'Get medical care today — visit a doctor or hospital within the next few hours.' },
  soon: { label: 'See a doctor soon', advice: 'Book a doctor visit within the next few days. Seek care sooner if you get worse.' },
  self_care: { label: 'Self-care', advice: 'This can usually be managed at home. See a doctor if it gets worse or does not improve.' },
};

const SPECIALTIES = {
  general_medicine: 'General Medicine', cardiology: 'Cardiology', neurology: 'Neurology', neurosurgery: 'Neurosurgery',
  orthopedics: 'Orthopedics', general_surgery: 'General Surgery', obstetrics: 'Obstetrics & Gynaecology',
  pediatrics: 'Pediatrics', pulmonology: 'Pulmonology (chest)', gastroenterology: 'Gastroenterology',
  nephrology: 'Nephrology (kidney)', urology: 'Urology', ent: 'ENT (ear, nose, throat)', ophthalmology: 'Ophthalmology (eye)',
  psychiatry: 'Psychiatry / mental health', oncology: 'Oncology', plastic_surgery: 'Plastic & Burns Surgery',
  dermatology: 'Dermatology (skin)', cardiac_surgery: 'Cardiac Surgery',
};

const CONDITIONS = ['heart_attack', 'stroke', 'major_trauma', 'breathing_emergency', 'pregnancy_emergency',
  'child_emergency', 'burns', 'poisoning', 'kidney_problem', 'fracture'];

const EMERGENCY_NUMBERS = [
  { label: 'Ambulance', number: '108' },
  { label: 'National emergency', number: '112' },
];
const CRISIS_NUMBERS = [{ label: 'Tele-MANAS mental health (free, 24x7)', number: '14416' }];

const DISCLAIMER = 'ArogyaConnect gives guidance on how urgently to seek care. It is not a diagnosis and does not replace a doctor.';

const supabase = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  : null;

const maxLevel = (a, b) => (b && (!a || LEVEL_RANK[b] > LEVEL_RANK[a]) ? b : a);
const uniq = (arr) => [...new Set(arr.filter(Boolean))];

function systemPrompt() {
  return `You are the triage component of ArogyaConnect, a hospital navigation app in Pune, India.
Your ONLY job: decide how urgently the person should seek care, and which medical specialty fits.

STRICT RULES
- NEVER name a disease, condition or diagnosis, and never say "you may have", "this could be", "sounds like". Describe urgency and next steps only.
- Give self-care and warning-sign advice ONLY if it appears in the GUIDANCE NOTES provided. If no note fits, leave self_care empty.
- When unsure between two urgency levels, choose the MORE urgent one. Lean more urgent for babies, children, adults over 65, pregnancy, or long-term illness.
- If important information is missing (duration, age, severity), ask up to 3 short follow_up_questions.
- If the text is not about health or symptoms, set is_medical to false.
- Plain, calm, simple English. No markdown. Each list item under 25 words.

URGENCY LEVELS
- "emergency": possibly life-threatening; call 108/112 or go to an emergency department now.
- "urgent": should see a doctor today (within 24 hours).
- "soon": book a doctor visit within a few days.
- "self_care": can be managed at home; see a doctor if it worsens.

Return ONLY this JSON:
{
  "is_medical": true,
  "urgency": "emergency" | "urgent" | "soon" | "self_care",
  "specialty": one of ${JSON.stringify(Object.keys(SPECIALTIES))},
  "condition_code": one of ${JSON.stringify(CONDITIONS)} or null (only for these emergency/urgent categories),
  "summary": "one calm sentence on what to do next",
  "reasons": ["why this urgency, referring to the symptoms described (max 3)"],
  "self_care": ["only from the guidance notes (max 4)"],
  "see_doctor_if": ["warning signs to watch for, from the guidance notes (max 4)"],
  "follow_up_questions": ["max 3, only if needed"],
  "source_ids": ["ids of the guidance notes you used"]
}`;
}

function userPrompt(symptoms, ctx, notes) {
  const about = [
    ctx.ageYears != null ? `Age: ${ctx.ageYears} years` : null,
    ctx.sex ? `Sex: ${ctx.sex}` : null,
    ctx.pregnant ? 'Pregnant: yes' : null,
  ].filter(Boolean).join('\n');
  const guidance = notes.length
    ? notes.map((n) => `[${n.id}] ${n.title} (${n.publisher})\nSelf-care: ${(n.self_care || []).join(' ')}\nSee a doctor if: ${(n.see_doctor_if || []).join(' ')}`).join('\n\n')
    : '(no matching guidance notes)';
  return `SYMPTOMS (as typed by the person):\n"""${symptoms}"""\n${about ? `\nABOUT THE PERSON:\n${about}\n` : ''}\nGUIDANCE NOTES:\n${guidance}`;
}

async function logTriage(row) {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.from('triage_logs').insert(row).select('id').single();
    if (error) throw error;
    return data.id;
  } catch (err) {
    console.warn('triage log failed:', err.message);
    return null;
  }
}

function emergencyResponse(flags) {
  const p = flags.primary;
  const emergencies = flags.matches.filter((m) => m.level === 'emergency');
  return {
    urgency: 'emergency',
    red_flag: true,
    crisis: emergencies.some((m) => m.crisis),
    summary: p.crisis
      ? 'Please reach out for support right now. You do not have to face this alone.'
      : `${p.label}. This needs emergency care now.`,
    reasons: emergencies.map((m) => m.label),
    first_aid: uniq(emergencies.flatMap((m) => m.first_aid || [])).slice(0, 5),
    self_care: [],
    see_doctor_if: [],
    follow_up_questions: [],
    condition_code: p.condition,
    specialty: p.specialty,
    sources: uniq([...emergencies.map((m) => m.source), 'emergency']).map(getSource).filter(Boolean),
  };
}

/**
 * @param {string} symptoms
 * @param {{ageYears?: number, sex?: string, pregnant?: boolean}} context
 * @param {{useRules?: boolean, useAI?: boolean, log?: boolean}} options
 *   Evaluation switches (server/evaluation): the app always uses the defaults.
 *   useRules=false -> AI only (no red flags, no minimum urgency)
 *   useAI=false    -> rules only (no match -> "soon", the cautious default)
 *   log=false      -> do not write to triage_logs
 */
async function triage(symptoms, context = {}, options = {}) {
  const { useRules = true, useAI = true, log = true } = options;
  const started = Date.now();
  const text = String(symptoms || '').trim().slice(0, 2000);
  const ctx = {
    ageYears: context.ageYears != null && context.ageYears !== '' && Number.isFinite(Number(context.ageYears)) ? Number(context.ageYears) : null,
    sex: ['male', 'female', 'other'].includes(context.sex) ? context.sex : null,
    pregnant: !!context.pregnant,
  };

  // 1. Rules first.
  const flags = useRules ? checkRedFlags(text, ctx) : { level: null, matches: [], primary: null };
  let result;
  let path;
  let model = null;
  let filtered = 0;

  if (flags.level === 'emergency') {
    path = 'red_flag';
    result = emergencyResponse(flags);
  } else if (!useAI) {
    // Rules-only baseline (evaluation): a minimum-urgency match, else "soon".
    path = 'rules_only';
    const strongest = flags.matches.find((m) => m.level === flags.level);
    result = {
      urgency: flags.level || 'soon', red_flag: false, crisis: false, summary: '', reasons: flags.matches.map((m) => m.label),
      first_aid: [], self_care: [], see_doctor_if: [], follow_up_questions: [],
      condition_code: strongest?.condition || null, specialty: strongest?.specialty || 'general_medicine', sources: [],
    };
  } else {
    // 2. Retrieve guidance. 3. Ask the AI.
    const notes = retrieve(text);
    try {
      const completion = await createChatCompletionWithFallback({
        messages: [
          { role: 'system', content: systemPrompt() },
          { role: 'user', content: userPrompt(text, ctx, notes) },
        ],
        temperature: 0.1,
        response_format: { type: 'json_object' },
      });
      model = completion.model || null;
      const ai = JSON.parse(completion.choices[0]?.message?.content || '{}');

      if (ai.is_medical === false) {
        return {
          not_medical: true,
          summary: 'This does not look like a description of symptoms. Please describe how you feel, for example "fever and headache for 2 days".',
          disclaimer: DISCLAIMER,
        };
      }

      // 4. Safety checks on the AI output.
      const allowedSources = new Set(notes.map((n) => n.id));
      const summary = cleanText(ai.summary);
      const reasons = cleanList(ai.reasons);
      const selfCare = cleanList(ai.self_care);
      const seeIf = cleanList(ai.see_doctor_if);
      const questions = cleanList(ai.follow_up_questions);
      filtered = summary.removed + reasons.removed + selfCare.removed + seeIf.removed + questions.removed;

      const aiUrgency = URGENCY[ai.urgency] ? ai.urgency : 'soon';
      path = 'ai';
      result = {
        urgency: aiUrgency,
        red_flag: false,
        crisis: false,
        summary: summary.text,
        reasons: reasons.items.slice(0, 3),
        first_aid: [],
        self_care: notes.length ? selfCare.items.slice(0, 4) : [],
        see_doctor_if: seeIf.items.slice(0, 4),
        follow_up_questions: questions.items.slice(0, 3),
        condition_code: CONDITIONS.includes(ai.condition_code) ? ai.condition_code : null,
        specialty: SPECIALTIES[ai.specialty] ? ai.specialty : 'general_medicine',
        sources: (Array.isArray(ai.source_ids) ? ai.source_ids : []).filter((id) => allowedSources.has(id)).map(getSource).filter(Boolean),
      };
    } catch (err) {
      // AI unavailable: conservative rule-based answer from the guidance notes.
      console.warn('AI triage failed, using fallback:', err.message);
      path = 'fallback';
      const top = notes[0];
      result = {
        urgency: 'soon',
        red_flag: false,
        crisis: false,
        summary: 'Our assistant is unavailable right now, so we are being cautious: please see a doctor.',
        reasons: [],
        first_aid: [],
        self_care: top ? (top.self_care || []).slice(0, 3) : [],
        see_doctor_if: top ? (top.see_doctor_if || []).slice(0, 3) : [],
        follow_up_questions: [],
        condition_code: null,
        specialty: 'general_medicine',
        sources: top ? [getSource(top.id)] : [],
      };
    }

    // Rules set a minimum urgency the AI cannot go below.
    const floorMatches = flags.matches;
    if (floorMatches.length) {
      const floor = flags.level;
      if (LEVEL_RANK[floor] > LEVEL_RANK[result.urgency]) {
        result.urgency = floor;
        result.summary = URGENCY[floor].advice;
      }
      result.reasons = uniq([...floorMatches.map((m) => m.label), ...result.reasons]).slice(0, 4);
      const strongest = floorMatches.find((m) => m.level === floor);
      if (strongest?.condition && !result.condition_code) result.condition_code = strongest.condition;
      if (strongest && result.specialty === 'general_medicine') result.specialty = strongest.specialty;
      result.sources = uniq([...result.sources.map((s) => s.id), ...floorMatches.map((m) => m.source)]).map(getSource).filter(Boolean);
    }
  }

  const latency = Date.now() - started;

  // 5. Anonymous log (no user id, no email).
  const triageId = !log ? null : await logTriage({
    symptoms_text: text,
    red_flag_triggered: path === 'red_flag',
    red_flags: flags.matches.map((m) => m.id),
    urgency: result.urgency,
    condition_code: result.condition_code,
    specialty: result.specialty,
    model: path === 'ai' ? model : path,
    latency_ms: latency,
  });

  return {
    triage_id: triageId,
    ...result,
    summary: result.summary || URGENCY[result.urgency].advice,
    urgency_label: URGENCY[result.urgency].label,
    urgency_advice: URGENCY[result.urgency].advice,
    specialty_label: SPECIALTIES[result.specialty] || result.specialty,
    emergency_numbers: result.urgency === 'emergency'
      ? (result.crisis ? [...CRISIS_NUMBERS, ...EMERGENCY_NUMBERS] : EMERGENCY_NUMBERS)
      : [],
    matched_rules: flags.matches.map(({ id, label, level }) => ({ id, label, level })),
    disclaimer: DISCLAIMER,
    engine: { path, model, filtered_sentences: filtered, latency_ms: latency },
  };
}

module.exports = { triage, URGENCY, SPECIALTIES };
