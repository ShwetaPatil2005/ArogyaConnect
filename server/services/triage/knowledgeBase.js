// Trusted-source knowledge base for the triage assistant.
//
// Each entry is a short paraphrase of public guidance from the NHS (UK National
// Health Service), WHO or India's Ministry of Health, with a link to the page it
// comes from (all links checked 26 Dec 2026). The AI may only give advice found
// here and may only cite these sources. Medical content should be reviewed by a
// doctor or the project mentor before any real-world use.

const KB = [
  {
    id: 'fever_adults', publisher: 'NHS', title: 'High temperature (fever) in adults',
    url: 'https://www.nhs.uk/conditions/fever-in-adults/',
    keywords: ['fever', 'temperature', 'bukhar', 'taap', 'chills', 'shivering'],
    self_care: ['Rest and drink plenty of fluids such as water.', 'Paracetamol or ibuprofen can help with discomfort if they are safe for you.', 'Wear light clothing; avoid bundling up.'],
    see_doctor_if: ['The fever lasts more than 3 days or keeps coming back.', 'You have a weakened immune system or other long-term conditions.', 'You feel very unwell, or the temperature is very high.'],
  },
  {
    id: 'fever_children', publisher: 'NHS', title: 'High temperature (fever) in children',
    url: 'https://www.nhs.uk/conditions/fever-in-children/',
    keywords: ['child', 'baby', 'kid', 'son', 'daughter', 'infant', 'fever', 'temperature'],
    self_care: ['Give the child plenty of fluids and watch for signs of dehydration.', 'Children\'s paracetamol or ibuprofen can be used if appropriate for their age.', 'Check on the child regularly, including during the night.'],
    see_doctor_if: ['The child is under 3 months old with a temperature of 38°C or higher, or 3–6 months with 39°C or higher.', 'The fever lasts 5 days or more.', 'The child is not feeding, seems dehydrated, or you are worried.'],
  },
  {
    id: 'headache', publisher: 'NHS', title: 'Headaches',
    url: 'https://www.nhs.uk/conditions/headaches/',
    keywords: ['headache', 'head pain', 'head ache', 'sir dard', 'doke dukhi'],
    self_care: ['Drink plenty of water and rest.', 'Paracetamol or ibuprofen may help if safe for you.', 'Try to reduce screen time and stress, and keep regular sleep.'],
    see_doctor_if: ['Headaches keep coming back or painkillers do not help.', 'The headache is worse in the morning or with coughing or straining.', 'There are other symptoms such as fever with a stiff neck, numbness, or vision changes (seek emergency care).'],
  },
  {
    id: 'migraine', publisher: 'NHS', title: 'Migraine',
    url: 'https://www.nhs.uk/conditions/migraine/',
    keywords: ['migraine', 'one side of head', 'throbbing', 'light sensitivity', 'aura'],
    self_care: ['Rest in a quiet, dark room.', 'Painkillers taken early in an attack may help if safe for you.', 'Keep a diary to spot triggers.'],
    see_doctor_if: ['Attacks are frequent (more than 5 days a month) or severe.', 'Usual treatment no longer helps.'],
  },
  {
    id: 'cold', publisher: 'NHS', title: 'Common cold',
    url: 'https://www.nhs.uk/conditions/common-cold/',
    keywords: ['cold', 'runny nose', 'blocked nose', 'sneezing', 'sardi', 'zukam'],
    self_care: ['Rest, drink plenty of fluids and eat healthily.', 'Gargling salt water may soothe a sore throat.', 'Most colds get better within 1 to 2 weeks.'],
    see_doctor_if: ['Symptoms last more than 3 weeks or get suddenly worse.', 'You have breathing difficulty or chest pain.', 'You have a long-term condition or weakened immune system.'],
  },
  {
    id: 'cough', publisher: 'NHS', title: 'Cough',
    url: 'https://www.nhs.uk/conditions/cough/',
    keywords: ['cough', 'khansi', 'khokla', 'phlegm', 'mucus'],
    self_care: ['Rest and drink plenty of fluids.', 'A warm drink with honey and lemon may ease a cough (not for babies under 1 year).'],
    see_doctor_if: ['The cough lasts more than 3 weeks.', 'You cough up blood (seek urgent care).', 'You have chest pain, breathlessness, or unexplained weight loss.'],
  },
  {
    id: 'sore_throat', publisher: 'NHS', title: 'Sore throat',
    url: 'https://www.nhs.uk/conditions/sore-throat/',
    keywords: ['sore throat', 'throat pain', 'gala dard', 'swallowing'],
    self_care: ['Gargle with warm salty water (adults).', 'Drink plenty of water and eat cool, soft foods.', 'Rest; most sore throats improve within a week.'],
    see_doctor_if: ['It does not improve after a week.', 'You often get sore throats or have a very high temperature.', 'You have difficulty swallowing saliva or breathing (seek emergency care).'],
  },
  {
    id: 'diarrhoea_vomiting', publisher: 'NHS', title: 'Diarrhoea and vomiting',
    url: 'https://www.nhs.uk/conditions/diarrhoea-and-vomiting/',
    keywords: ['diarrhoea', 'diarrhea', 'loose motion', 'vomit', 'vomiting', 'ulti', 'jullab', 'stomach upset'],
    self_care: ['Drink plenty of fluids; take small sips if you feel sick.', 'Oral rehydration solution (ORS) helps replace lost fluids and salts.', 'Rest and eat when you feel able to.'],
    see_doctor_if: ['Signs of dehydration such as passing little urine or feeling dizzy.', 'Diarrhoea lasts more than 7 days or vomiting more than 2 days.', 'There is blood in the diarrhoea or vomit (seek urgent care).'],
  },
  {
    id: 'food_poisoning', publisher: 'NHS', title: 'Food poisoning',
    url: 'https://www.nhs.uk/conditions/food-poisoning/',
    keywords: ['food poisoning', 'ate something', 'bad food', 'outside food', 'street food'],
    self_care: ['Rest and drink plenty of fluids, including ORS.', 'Eat small, plain meals when you feel ready.'],
    see_doctor_if: ['Symptoms do not improve after a few days.', 'You show signs of dehydration.', 'You are pregnant, elderly, or have a weakened immune system.'],
  },
  {
    id: 'dehydration', publisher: 'NHS', title: 'Dehydration',
    url: 'https://www.nhs.uk/conditions/dehydration/',
    keywords: ['dehydration', 'thirsty', 'dark urine', 'not passing urine', 'dry mouth'],
    self_care: ['Drink fluids such as water or ORS regularly.', 'Avoid strong sun and heavy exertion.'],
    see_doctor_if: ['Symptoms do not improve after drinking fluids.', 'You have not passed urine for 8 hours or more, or feel confused (seek urgent care).'],
  },
  {
    id: 'stomach_ache', publisher: 'NHS', title: 'Stomach ache',
    url: 'https://www.nhs.uk/conditions/stomach-ache/',
    keywords: ['stomach ache', 'stomach pain', 'abdominal pain', 'tummy pain', 'pet dard', 'pot dukhi', 'acidity', 'gas'],
    self_care: ['Rest and drink water; eat light meals.', 'A hot water bottle on the tummy may ease pain.'],
    see_doctor_if: ['The pain is severe, sudden, or keeps getting worse (seek urgent care).', 'Pain lasts more than a few days or keeps coming back.', 'You have blood in your stool or vomit, or a swollen tummy.'],
  },
  {
    id: 'back_pain', publisher: 'NHS', title: 'Back pain',
    url: 'https://www.nhs.uk/conditions/back-pain/',
    keywords: ['back pain', 'lower back', 'kamar dard', 'spine pain'],
    self_care: ['Stay as active as possible; gentle movement helps recovery.', 'Heat packs and painkillers may help if safe for you.'],
    see_doctor_if: ['Pain does not improve after a few weeks or is stopping daily activities.', 'You have numbness around the genitals or bottom, or trouble controlling bladder or bowels (seek emergency care).'],
  },
  {
    id: 'sprains', publisher: 'NHS', title: 'Sprains and strains',
    url: 'https://www.nhs.uk/conditions/sprains-and-strains/',
    keywords: ['sprain', 'strain', 'twisted', 'ankle', 'wrist', 'muscle pain', 'moch'],
    self_care: ['Rest, apply an ice pack wrapped in a towel, and raise the injured part.', 'Gradually start moving it again as pain allows.'],
    see_doctor_if: ['You cannot put weight on it or the injury looks deformed (seek urgent care).', 'It is not improving after a week.'],
  },
  {
    id: 'broken_bones', publisher: 'NHS', title: 'Broken arm, wrist or leg',
    url: 'https://www.nhs.uk/conditions/broken-leg/',
    keywords: ['fracture', 'broken bone', 'broken arm', 'broken leg', 'haddi', 'deformed'],
    self_care: ['Keep the injured part still and supported.', 'Do not eat or drink in case surgery is needed.'],
    see_doctor_if: ['Any suspected broken bone needs urgent assessment at a hospital.'],
  },
  {
    id: 'uti', publisher: 'NHS', title: 'Urinary tract infections (UTIs)',
    url: 'https://www.nhs.uk/conditions/urinary-tract-infections-utis/',
    keywords: ['burning urine', 'pain urinating', 'frequent urination', 'peshab', 'urine infection', 'cloudy urine'],
    self_care: ['Drink plenty of water.', 'Paracetamol may ease pain if safe for you.'],
    see_doctor_if: ['Symptoms do not improve in 2 days, or you are pregnant, male, or a child.', 'You have a high temperature, back or side pain, or blood in urine.'],
  },
  {
    id: 'dengue', publisher: 'WHO', title: 'Dengue and severe dengue',
    url: 'https://www.who.int/news-room/fact-sheets/detail/dengue-and-severe-dengue',
    keywords: ['dengue', 'mosquito', 'platelet', 'body ache', 'joint pain', 'pain behind eyes', 'rash'],
    self_care: ['Rest and drink plenty of fluids.', 'Paracetamol can ease pain and fever; avoid ibuprofen and aspirin unless a doctor advises.'],
    see_doctor_if: ['Fever with severe body ache during monsoon season should be assessed by a doctor.', 'Warning signs — severe stomach pain, persistent vomiting, bleeding gums or nose, blood in vomit or stool, extreme tiredness — need emergency care.'],
  },
  {
    id: 'malaria', publisher: 'WHO', title: 'Malaria',
    url: 'https://www.who.int/news-room/fact-sheets/detail/malaria',
    keywords: ['malaria', 'mosquito', 'chills', 'shivering', 'fever comes and goes'],
    self_care: ['Use mosquito nets and repellents to prevent bites.'],
    see_doctor_if: ['Fever with chills, especially in the monsoon or after travel, should be tested by a doctor within 24 hours.'],
  },
  {
    id: 'heat', publisher: 'NHS', title: 'Heat exhaustion and heatstroke',
    url: 'https://www.nhs.uk/conditions/heat-exhaustion-heatstroke/',
    keywords: ['heat', 'sun', 'summer', 'heatstroke', 'loo lagna', 'hot weather'],
    self_care: ['Move to a cool place, lie down and raise the feet slightly.', 'Drink water or ORS; cool the skin with water and a fan.'],
    see_doctor_if: ['Symptoms do not improve after 30 minutes of cooling.', 'Confusion, fits, or loss of consciousness — call 108/112.'],
  },
  {
    id: 'chest_pain', publisher: 'NHS', title: 'Chest pain',
    url: 'https://www.nhs.uk/conditions/chest-pain/',
    keywords: ['chest pain', 'chest tightness', 'chest pressure', 'chhati', 'chhati mein dard'],
    self_care: [],
    see_doctor_if: ['Any new chest pain should be checked by a doctor the same day.', 'Chest pain that spreads to the arm, jaw, neck or back, or comes with sweating or breathlessness — call 108/112.'],
  },
  {
    id: 'breathless', publisher: 'NHS', title: 'Shortness of breath',
    url: 'https://www.nhs.uk/conditions/shortness-of-breath/',
    keywords: ['breathless', 'short of breath', 'shortness of breath', 'breathing difficulty', 'saans', 'dham lagne', 'dhap'],
    self_care: [],
    see_doctor_if: ['New or worsening breathlessness should be checked by a doctor the same day.', 'Severe breathlessness, blue lips, or being unable to speak in full sentences — call 108/112.'],
  },
  {
    id: 'asthma_attack', publisher: 'NHS', title: 'Asthma attack',
    url: 'https://www.nhs.uk/conditions/asthma/asthma-attack/',
    keywords: ['asthma', 'wheeze', 'wheezing', 'inhaler'],
    self_care: ['Sit up straight and stay calm.', 'Take one puff of a reliever inhaler every 30 to 60 seconds, up to 10 puffs.'],
    see_doctor_if: ['Symptoms do not improve after 10 puffs, or you feel worse — call 108/112.'],
  },
  {
    id: 'dizziness', publisher: 'NHS', title: 'Dizziness',
    url: 'https://www.nhs.uk/conditions/dizziness/',
    keywords: ['dizzy', 'dizziness', 'giddy', 'chakkar', 'lightheaded', 'vertigo'],
    self_care: ['Lie down until the dizziness passes, then get up slowly.', 'Drink plenty of water.'],
    see_doctor_if: ['Dizziness keeps coming back or does not go away.', 'Dizziness with chest pain, a severe headache, slurred speech or weakness — call 108/112.'],
  },
  {
    id: 'rash_children', publisher: 'NHS', title: 'Rashes in babies and children',
    url: 'https://www.nhs.uk/conditions/rashes-babies-and-children/',
    keywords: ['rash', 'spots', 'itchy skin', 'red skin', 'hives'],
    self_care: ['Many rashes are harmless and go away on their own.'],
    see_doctor_if: ['The rash does not fade when a glass is pressed against it — get emergency help.', 'The person also has a fever or seems unwell.'],
  },
  {
    id: 'head_injury', publisher: 'NHS', title: 'Head injury and concussion',
    url: 'https://www.nhs.uk/conditions/head-injury-and-concussion/',
    keywords: ['head injury', 'hit my head', 'bumped head', 'fell on head', 'concussion'],
    self_care: ['Rest and avoid stress; hold an ice pack on the area.', 'Have an adult stay with you for the first 24 hours.'],
    see_doctor_if: ['After a head injury, go to hospital if there is vomiting, a worsening headache, confusion, drowsiness, or a fit.'],
  },
  {
    id: 'burns', publisher: 'NHS', title: 'Burns and scalds',
    url: 'https://www.nhs.uk/conditions/burns-and-scalds/',
    keywords: ['burn', 'burnt', 'scald', 'hot water', 'jal gaya', 'bhajla'],
    self_care: ['Cool the burn with cool running water for 20 minutes; do not use ice or butter.', 'Cover it loosely with cling film or a clean plastic bag.'],
    see_doctor_if: ['Large or deep burns, burns on the face, hands, feet or genitals, chemical or electrical burns — go to hospital.'],
  },
  {
    id: 'mental_health', publisher: 'Ministry of Health and Family Welfare, India', title: 'Tele-MANAS mental health helpline',
    url: 'https://telemanas.mohfw.gov.in/',
    keywords: ['stress', 'anxiety', 'depressed', 'depression', 'panic', 'sad', 'cannot sleep', 'lonely', 'tension'],
    self_care: ['Talk to someone you trust about how you feel.', 'Tele-MANAS offers free, confidential support 24x7 on 14416 or 1-800-891-4416.'],
    see_doctor_if: ['Low mood or anxiety lasts more than 2 weeks or affects daily life.', 'Any thoughts of self-harm — call 14416 or 112 now.'],
  },
  // Sources used by the red-flag rules
  { id: 'heart_attack', publisher: 'NHS', title: 'Heart attack', url: 'https://www.nhs.uk/conditions/heart-attack/', keywords: [] },
  { id: 'stroke', publisher: 'NHS', title: 'Stroke symptoms', url: 'https://www.nhs.uk/conditions/stroke/symptoms/', keywords: [] },
  { id: 'anaphylaxis', publisher: 'NHS', title: 'Anaphylaxis', url: 'https://www.nhs.uk/conditions/anaphylaxis/', keywords: [] },
  { id: 'sepsis', publisher: 'NHS', title: 'Sepsis', url: 'https://www.nhs.uk/conditions/sepsis/', keywords: [] },
  { id: 'meningitis', publisher: 'NHS', title: 'Meningitis', url: 'https://www.nhs.uk/conditions/meningitis/', keywords: [] },
  { id: 'seizure', publisher: 'NHS', title: 'What to do if someone has a seizure', url: 'https://www.nhs.uk/conditions/what-to-do-if-someone-has-a-seizure-fit/', keywords: [] },
  { id: 'poisoning', publisher: 'NHS', title: 'Poisoning', url: 'https://www.nhs.uk/conditions/poisoning/', keywords: [] },
  { id: 'snakebite', publisher: 'WHO', title: 'Snakebite envenoming', url: 'https://www.who.int/news-room/fact-sheets/detail/snakebite-envenoming', keywords: [] },
  { id: 'pregnancy', publisher: 'NHS', title: 'Pregnancy complications', url: 'https://www.nhs.uk/pregnancy/related-conditions/complications/', keywords: [] },
  { id: 'suicide', publisher: 'NHS', title: 'Help for suicidal thoughts', url: 'https://www.nhs.uk/conditions/suicide/', keywords: [] },
  { id: 'emergency', publisher: 'NHS', title: 'When to call for an ambulance', url: 'https://www.nhs.uk/nhs-services/urgent-and-emergency-care-services/when-to-call-999/', keywords: [] },
];

const byId = new Map(KB.map((e) => [e.id, e]));

function getSource(id) {
  const e = byId.get(id);
  return e ? { id: e.id, title: e.title, publisher: e.publisher, url: e.url } : null;
}

// Simple keyword retrieval: score each entry by how many of its keywords
// appear in the text; return the best few.
function retrieve(text, limit = 4) {
  const t = ` ${String(text || '').toLowerCase()} `;
  return KB
    .filter((e) => e.keywords.length)
    .map((e) => ({ e, score: e.keywords.reduce((s, k) => s + (t.includes(k) ? k.split(' ').length : 0), 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.e);
}

module.exports = { KB, retrieve, getSource };
