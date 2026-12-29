// Rule-based red-flag detection. Runs BEFORE the AI, is deterministic, and
// cannot be overridden by it.
//
//  level 'emergency' -> the AI is skipped; the patient is told to call 108/112.
//  level 'urgent'    -> a minimum urgency: the AI may raise it, never lower it.
//
// Rules follow NHS "call 999 (India: 108/112)" guidance; each names its source
// in knowledgeBase.js. Phrases include common Hindi/Marathi words written in
// English letters. Medical content should be reviewed by a doctor.

const P = {
  chestPain: /chest (pain|pressure|tightness|heaviness|discomfort)|(elephant|weight|something heavy) (is )?(sitting |pressing )?on (my |his |her |the )?chest|pain in (my |the )?chest|tight(ness)? in (my |the )?chest|crushing chest|squeezing (in|of) (my |the )?chest|chhati (me|mein|main) dard|chhatit dukh/,
  cardiacAssoc: /sweat|left arm|arm pain|pain (in|down|spreading to) (my |the )?(left )?arm|jaw|neck|upper back|breathless|short(ness)? of breath|nausea|vomit|dizz|faint|ghabrahat/,
  heartAttack: /heart attack|cardiac arrest/,
  stroke: /face (is )?(droop|drooping|dropping|fallen)|facial droop|droop(ing|y)? face|mouth (is )?(droop|twisted|tilted)|slurred speech|speech (is )?slurred|can'?t speak (properly|clearly)|cannot speak (properly|clearly)|sudden(ly)? (confus|weak|numb)|one side (of (my |the |his |her )?(body|face) )?(is )?(weak|numb|paraly)|(weak|numb)ness (on|in) one side|paraly[sz]|lakwa|sudden (loss of )?vision loss|suddenly (can'?t|cannot) see|(suddenly )?(can'?t|cannot|unable to) (lift|raise|move) (my |his |her |their )?(right |left )?(arm|leg|hand)|(words|speech) (are |is )?(coming out )?(jumbled|garbled|mixed up|not making sense)|jumbled (words|speech)/,
  cantBreathe: /can'?t breathe|cannot breathe|unable to breathe|not able to breathe|struggling to breathe|gasping|choking|blue lips|lips (are |turning )?blue|can'?t speak in full sentences|saans nahi|saans (nahi )?(aa|le) (raha|rahi|pa)|shwas (gheta|ghet) yet nahi/,
  breathless: /breathless|short(ness)? of breath|breathing (difficulty|problem|trouble)|difficulty (in )?breathing|hard to breathe|saans (phool|ki takleef)|dham lag|dhap lag/,
  unconscious: /unconscious|unresponsive|not responding|passed out and (not|won'?t)|(won'?t|will not|not) wak(e|ing) up|collapsed|behosh|shuddh (nahi|harpali)/,
  seizure: /seizure|convulsion|fitting|having (a )?fits?|had (a )?fits?|mirgi|jhatke|aakdi/,
  bleedingHeavy: /bleeding (heavily|a lot|badly|profusely|won'?t stop|not stopping|does ?n'?t stop)|heavy bleeding|lot of blood|blood (is )?(spurting|gushing|pouring)|won'?t stop bleeding|can'?t stop (the )?bleeding|bahut khoon/,
  bloodGI: /vomit(ing|ed)? blood|blood in (my |the )?vomit|cough(ing|ed)? (up )?blood|blood in (my |the )?(cough|sputum)|black (tarry )?stool|khoon (ki )?ulti/,
  trauma: /(road|car|bike|scooter|vehicle|traffic|motorcycle|two.?wheeler) accident|hit by (a |an )?(car|bike|vehicle|truck|bus)|fell (off|from) (a |the )?(height|roof|building|terrace|stairs|ladder|tree)|stab(bed)?|gunshot|deep (cut|wound)|accident (zala|hua)/,
  headInjury: /head injury|hit (my |his |her |their )?head|fell on (my |his |her )?head|bang(ed)? (my |his |her )?head/,
  headInjurySerious: /vomit|unconscious|confus|drows|seizure|fit|bleeding from (the )?(ear|nose)|clear fluid/,
  anaphylaxisSwelling: /(swelling|swollen) (of |in )?(the |my |his |her )?(lips?|tongue|throat|face|mouth)|(lips?|tongue|throat|face) (is |are |getting )?(swelling|swollen)|throat (is )?(closing|tight)/,
  allergy: /allerg|bee sting|wasp sting|after (eating|taking) (peanut|medicine|injection)/,
  poisoning: /poison|overdose|over.?dose|swallowed (bleach|acid|pesticide|kerosene|phenyl|rat poison|battery|pills|tablets)|took too many (pills|tablets|sleeping pills)|(swallowed|took|taken|ate) (about |around |nearly |over )?([1-9]\d+|ten|twenty|thirty|forty|fifty|a lot of|so many|too many|all (my|the)) (sleeping |blood pressure |bp |paracetamol |diabetes )?(pills|tablets)|drank (pesticide|poison|acid|kerosene|phenyl)|zeher|vish/,
  bite: /snake ?bite|bitten by (a )?snake|scorpion|saap ne kaata|saap chavla|vinchu/,
  burnSevere: /electric(al)? (shock|burn)|chemical burn|acid (burn|attack)|burn(s|ed|t)? (on|to) (the |my |his |her )?(face|neck|genital|whole)|large burn|deep burn|burn(s)? (all )?over (the |my |his |her )?body|fire accident/,
  pregnant: /pregnan|garbhvati|garodar|weeks? pregnant/,
  pregnancyDanger: /bleeding|severe (abdominal|stomach|belly|tummy) pain|water (broke|has broken)|fluid leak|baby (is )?not moving|reduced (fetal |baby )?movement|fits?|seizure|severe headache|blurred vision|swelling of (face|hands)/,
  baby: /\b(baby|infant|newborn|new.?born|(\d+|one|two|three|four|five|six) (week|month)s? old)\b/,
  babyDanger: /fever|temperature|not feeding|won'?t feed|floppy|limp|unresponsive|not waking|blue|breathing (fast|difficult|hard)|grunting|rash|fit|seizure|bulging/,
  fever: /fever|high temperature|temperature of|bukhar|taap/,
  meningSepsis: /stiff neck|neck (is )?stiff|rash (that )?(does ?n'?t|won'?t|doesn'?t) fade|non.?blanching|purple (rash|spots)|very (drowsy|sleepy|confused)|confus|mottled|cold (hands and feet|and clammy)|(skin|lips) (is |are )?(blue|grey|pale)/,
  thunderclap: /worst headache|sudden (and )?severe headache|thunderclap|headache like (being )?hit|sudden (very )?bad headache/,
  selfHarm: /suicid|kill (my ?self|myself)|end (my|it) (life|all)|want to die|self.?harm|hurt myself|no reason to live|no point (in )?(living|going on)|(thinking|thought) (about|of) (ending|taking) (it|my life|my own life)|ending it all|(don'?t|do not) want to (live|be alive)|marna chahta|marna chahti|jeev dyaycha/,
  heatSevere: /(heat|sun) ?stroke|(heat|sun|summer|hot).{0,40}(confus|unconscious|collapsed|fainted|not sweating|fits?)/,
  dengueWarn: /bleeding gums|gum(s)? bleeding|nose ?bleed|bleeding from (the )?nose|blood in (stool|urine|vomit)|persistent vomiting|severe (stomach|abdominal) pain/,
  fractureSigns: /can'?t (put weight|walk|move)|cannot (put weight|walk|move)|bone (is )?(sticking out|visible|deformed)|deformed|looks (bent|out of shape)|fracture/,
  severeAbdo: /severe (stomach|abdominal|belly|tummy) pain|unbearable (stomach|abdominal) pain|sudden (severe )?(stomach|abdominal) pain/,
  longFever: /(fever|temperature|bukhar).{0,40}(3|4|5|6|7|three|four|five|six|seven|several|many) days|(3|4|5|6|7|three|four|five) days.{0,40}(fever|temperature|bukhar)|10[3-5](\.\d)? ?(°|deg|f\b)|39\.[5-9]|40(\.\d)? ?(°|deg|c\b)/,
  bloodUrineStool: /blood in (my |the )?(urine|stool|poo)|bloody (urine|stool|diarrh)/,
};

// "no chest pain", "without sweating", "not breathless" should not count.
const NEGATION = /\b(no|not|never|without|denies|deny|nahi|nahin|nai)\b[^.,;!?]{0,25}$/;

function has(text, re) {
  const g = new RegExp(re.source, 'g');
  let m;
  while ((m = g.exec(text))) {
    if (!NEGATION.test(text.slice(Math.max(0, m.index - 40), m.index))) return true;
    if (m[0].length === 0) g.lastIndex++;
  }
  return false;
}

const RULES = [
  { id: 'heart_attack', level: 'emergency', condition: 'heart_attack', specialty: 'cardiology', source: 'heart_attack',
    label: 'Possible heart attack signs',
    test: (t) => has(t, P.heartAttack) || (has(t, P.chestPain) && has(t, P.cardiacAssoc)),
    first_aid: ['Call 108 or 112 now. Do not drive yourself.', 'Sit down, rest and stay calm. Loosen tight clothing.', 'If you are not allergic, chew one 300 mg aspirin tablet while waiting, unless a doctor has told you not to.'] },
  { id: 'stroke', level: 'emergency', condition: 'stroke', specialty: 'neurology', source: 'stroke',
    label: 'Possible stroke signs (FAST: Face, Arms, Speech, Time)',
    test: (t) => has(t, P.stroke),
    first_aid: ['Call 108 or 112 now — stroke treatment works best within the first hours.', 'Note the time the symptoms started.', 'Do not give food, drink or medicine.'] },
  { id: 'thunderclap_headache', level: 'emergency', condition: 'stroke', specialty: 'neurology', source: 'emergency',
    label: 'Sudden, very severe headache',
    test: (t) => has(t, P.thunderclap),
    first_aid: ['Call 108 or 112 now.', 'Lie down in a quiet place and do not take any more medicine until assessed.'] },
  { id: 'breathing', level: 'emergency', condition: 'breathing_emergency', specialty: 'pulmonology', source: 'breathless',
    label: 'Severe breathing difficulty',
    test: (t) => has(t, P.cantBreathe),
    first_aid: ['Call 108 or 112 now.', 'Sit upright; loosen tight clothing.', 'If the person uses a reliever inhaler, help them use it.'] },
  { id: 'anaphylaxis', level: 'emergency', condition: 'breathing_emergency', specialty: 'general_medicine', source: 'anaphylaxis',
    label: 'Possible severe allergic reaction',
    test: (t) => has(t, P.anaphylaxisSwelling) || (has(t, P.allergy) && (has(t, P.breathless) || has(t, P.cantBreathe))),
    first_aid: ['Call 108 or 112 now.', 'If the person has an adrenaline auto-injector, use it in the outer thigh.', 'Lie them down with legs raised, or sit up if breathing is hard.'] },
  { id: 'unconscious', level: 'emergency', condition: null, specialty: 'general_medicine', source: 'emergency',
    label: 'Unconscious or not responding',
    test: (t) => has(t, P.unconscious),
    first_aid: ['Call 108 or 112 now.', 'If they are breathing, place them on their side (recovery position).', 'If they are not breathing, start chest compressions if you know how.'] },
  { id: 'seizure', level: 'emergency', condition: null, specialty: 'neurology', source: 'seizure',
    label: 'Seizure (fit)',
    test: (t) => has(t, P.seizure),
    first_aid: ['Call 108 or 112, especially if it is a first seizure or lasts more than 5 minutes.', 'Move dangerous objects away; cushion the head. Do not put anything in the mouth.', 'Afterwards, place the person on their side.'] },
  { id: 'heavy_bleeding', level: 'emergency', condition: 'major_trauma', specialty: 'general_surgery', source: 'emergency',
    label: 'Heavy bleeding',
    test: (t) => has(t, P.bleedingHeavy),
    first_aid: ['Call 108 or 112 now.', 'Press firmly on the wound with a clean cloth and keep pressing.', 'Raise the injured part if possible.'] },
  { id: 'gi_bleeding', level: 'emergency', condition: null, specialty: 'gastroenterology', source: 'emergency',
    label: 'Vomiting or coughing up blood',
    test: (t) => has(t, P.bloodGI),
    first_aid: ['Call 108 or 112, or go to the nearest emergency department now.', 'Do not eat or drink until assessed.'] },
  { id: 'major_trauma', level: 'emergency', condition: 'major_trauma', specialty: 'general_surgery', source: 'emergency',
    label: 'Serious injury',
    test: (t) => has(t, P.trauma) || (has(t, P.headInjury) && has(t, P.headInjurySerious)),
    first_aid: ['Call 108 or 112 now.', 'Do not move the person if a neck or back injury is possible, unless they are in danger.', 'Press on any bleeding with a clean cloth.'] },
  { id: 'poisoning', level: 'emergency', condition: 'poisoning', specialty: 'general_medicine', source: 'poisoning',
    label: 'Possible poisoning or overdose',
    test: (t) => has(t, P.poisoning),
    first_aid: ['Call 108 or 112 now.', 'Do not try to make the person vomit.', 'Take the packet or bottle with you to the hospital.'] },
  { id: 'snake_scorpion_bite', level: 'emergency', condition: 'poisoning', specialty: 'general_medicine', source: 'snakebite',
    label: 'Snake or scorpion bite',
    test: (t) => has(t, P.bite),
    first_aid: ['Go to the nearest hospital now (call 108); anti-venom is given at hospitals.', 'Keep the person still and calm; keep the bitten limb still.', 'Do not cut the wound, suck the venom or tie a tight band.'] },
  { id: 'severe_burn', level: 'emergency', condition: 'burns', specialty: 'plastic_surgery', source: 'burns',
    label: 'Serious burn',
    test: (t) => has(t, P.burnSevere),
    first_aid: ['Call 108 or 112.', 'Cool the burn with cool running water for 20 minutes (not ice).', 'Remove jewellery near the burn; cover loosely with cling film or a clean cloth.'] },
  { id: 'pregnancy_danger', level: 'emergency', condition: 'pregnancy_emergency', specialty: 'obstetrics', source: 'pregnancy',
    label: 'Danger sign in pregnancy',
    test: (t, ctx) => (ctx.pregnant || has(t, P.pregnant)) && has(t, P.pregnancyDanger),
    first_aid: ['Call 108 or 112, or go to the maternity unit now.', 'Lie on your left side while waiting.'] },
  { id: 'baby_danger', level: 'emergency', condition: 'child_emergency', specialty: 'pediatrics', source: 'fever_children',
    label: 'Danger sign in a baby',
    test: (t, ctx) => ((ctx.ageMonths != null && ctx.ageMonths < 12) || has(t, P.baby)) && has(t, P.babyDanger),
    first_aid: ['Take the baby to the nearest emergency department now, or call 108.', 'Keep the baby warm but not overdressed.'] },
  { id: 'meningitis_sepsis', level: 'emergency', condition: null, specialty: 'general_medicine', source: 'meningitis',
    label: 'Fever with danger signs (stiff neck, rash that does not fade, confusion)',
    test: (t) => has(t, P.fever) && has(t, P.meningSepsis),
    first_aid: ['Call 108 or 112, or go to the emergency department now.'] },
  { id: 'heatstroke', level: 'emergency', condition: null, specialty: 'general_medicine', source: 'heat',
    label: 'Possible heatstroke',
    test: (t) => has(t, P.heatSevere),
    first_aid: ['Call 108 or 112.', 'Move the person to a cool place and cool them with water and a fan.', 'Give sips of water only if they are awake.'] },
  { id: 'dengue_warning', level: 'emergency', condition: null, specialty: 'general_medicine', source: 'dengue',
    label: 'Fever with bleeding or severe warning signs',
    test: (t) => has(t, P.fever) && has(t, P.dengueWarn),
    first_aid: ['Go to the nearest emergency department now.', 'Avoid ibuprofen and aspirin.'] },
  { id: 'self_harm', level: 'emergency', condition: null, specialty: 'psychiatry', source: 'mental_health', crisis: true,
    label: 'Thoughts of suicide or self-harm',
    test: (t) => has(t, P.selfHarm),
    first_aid: ['You are not alone. Please call Tele-MANAS on 14416 (free, 24x7) or 112 now.', 'If you are in immediate danger, call 112 or go to the nearest emergency department.', 'Stay with someone you trust and remove anything you could use to hurt yourself.'] },

  // ---- Minimum-urgency rules (the AI may go higher, never lower) ----
  { id: 'chest_pain', level: 'urgent', condition: null, specialty: 'cardiology', source: 'chest_pain',
    label: 'Chest pain should be checked by a doctor today',
    test: (t) => has(t, P.chestPain) },
  { id: 'breathless', level: 'urgent', condition: null, specialty: 'pulmonology', source: 'breathless',
    label: 'Breathlessness should be checked by a doctor today',
    test: (t) => has(t, P.breathless) },
  { id: 'head_injury', level: 'urgent', condition: null, specialty: 'general_medicine', source: 'head_injury',
    label: 'Head injury should be assessed',
    test: (t) => has(t, P.headInjury) },
  { id: 'possible_fracture', level: 'urgent', condition: 'fracture', specialty: 'orthopedics', source: 'broken_bones',
    label: 'Possible broken bone',
    test: (t) => has(t, P.fractureSigns) },
  { id: 'severe_abdominal_pain', level: 'urgent', condition: null, specialty: 'general_surgery', source: 'stomach_ache',
    label: 'Severe stomach pain should be assessed today',
    test: (t) => has(t, P.severeAbdo) },
  { id: 'long_or_high_fever', level: 'urgent', condition: null, specialty: 'general_medicine', source: 'fever_adults',
    label: 'Fever lasting 3+ days or very high',
    test: (t) => has(t, P.longFever) },
  { id: 'blood_urine_stool', level: 'urgent', condition: null, specialty: 'general_medicine', source: 'diarrhoea_vomiting',
    label: 'Blood in urine or stool',
    test: (t) => has(t, P.bloodUrineStool) },
  { id: 'pregnant_unwell', level: 'soon', condition: null, specialty: 'obstetrics', source: 'pregnancy',
    label: 'Feeling unwell during pregnancy',
    test: (t, ctx) => ctx.pregnant || has(t, P.pregnant) },
  { id: 'infant', level: 'urgent', condition: 'child_emergency', specialty: 'pediatrics', source: 'fever_children',
    label: 'Babies under 1 year should be seen by a doctor promptly',
    test: (t, ctx) => (ctx.ageMonths != null && ctx.ageMonths < 12) || has(t, P.baby) },
];

const LEVEL_RANK = { self_care: 0, soon: 1, urgent: 2, emergency: 3 };

/**
 * @param {string} text  symptoms as typed by the user
 * @param {{ageYears?: number, pregnant?: boolean}} context
 * @returns {{ level: string|null, matches: object[], primary: object|null }}
 */
function checkRedFlags(text, context = {}) {
  const t = ` ${String(text || '').toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ')} `;
  const ctx = {
    pregnant: !!context.pregnant,
    ageMonths: context.ageYears != null && Number.isFinite(Number(context.ageYears)) ? Number(context.ageYears) * 12 : null,
  };
  const matches = RULES.filter((r) => r.test(t, ctx)).map(({ test, ...r }) => r);
  const emergencies = matches.filter((m) => m.level === 'emergency');
  const primary = emergencies[0] || matches[0] || null;
  const level = matches.reduce((best, m) => (best == null || LEVEL_RANK[m.level] > LEVEL_RANK[best] ? m.level : best), null);
  return { level, matches, primary };
}

// First-aid guide for Emergency Mode: one entry per emergency condition, taken
// from the same rules (so the steps match what the triage engine says).
function firstAidGuide() {
  const guide = {};
  for (const r of RULES) {
    if (r.level !== 'emergency' || !r.condition || guide[r.condition]) continue;
    guide[r.condition] = { label: r.label, specialty: r.specialty, first_aid: r.first_aid, source: r.source };
  }
  return guide;
}

module.exports = { checkRedFlags, firstAidGuide, LEVEL_RANK, RULES };
