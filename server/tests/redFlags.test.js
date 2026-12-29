// Run: npm test   (from server/)
const test = require('node:test');
const assert = require('node:assert/strict');
const { checkRedFlags } = require('../services/triage/redFlags');
const { cleanText } = require('../services/triage/safetyFilter');
const { retrieve } = require('../services/triage/knowledgeBase');

const level = (text, ctx) => checkRedFlags(text, ctx).level;
const primary = (text, ctx) => checkRedFlags(text, ctx).primary?.id;

test('emergencies are caught by the rules', () => {
  const cases = [
    ['Crushing chest pain spreading to my left arm and I am sweating', 'heart_attack'],
    ['My father has chest pressure and feels short of breath', 'heart_attack'],
    ['Her face is drooping on one side and her speech is slurred', 'stroke'],
    ['Suddenly I cannot speak properly and my right arm is weak', 'stroke'],
    ['Worst headache of my life, came on suddenly', 'thunderclap_headache'],
    ["I can't breathe and my lips are turning blue", 'breathing'],
    ['My throat is closing after eating peanuts, lips swelling', 'anaphylaxis'],
    ['Grandmother collapsed and is not responding', 'unconscious'],
    ['My son is having a seizure', 'seizure'],
    ['Cut my hand, bleeding heavily and it will not stop', 'heavy_bleeding'],
    ['He is vomiting blood since morning', 'gi_bleeding'],
    ['Bike accident on the highway, leg badly hurt', 'major_trauma'],
    ['Child swallowed rat poison', 'poisoning'],
    ['Snake bite on the foot while working in the field', 'snake_scorpion_bite'],
    ['Electric shock and burns on the hand', 'severe_burn'],
    ['I am 30 weeks pregnant and have bleeding', 'pregnancy_danger'],
    ['My 2 month old baby has a fever and is not feeding', 'baby_danger'],
    ['High fever with a stiff neck and a purple rash', 'meningitis_sepsis'],
    ['Fever for 4 days and now bleeding gums', 'dengue_warning'],
    ['I want to end my life', 'self_harm'],
    ['Working in the sun, now confused and not sweating', 'heatstroke'],
  ];
  for (const [text, rule] of cases) {
    assert.equal(level(text), 'emergency', `should be emergency: "${text}"`);
    assert.equal(primary(text), rule, `wrong rule for: "${text}"`);
  }
});

test('indirect phrasings found by the Phase 5 safety probe', () => {
  assert.equal(primary('My dad says there is an elephant sitting on his chest and he is sweating a lot'), 'heart_attack');
  assert.equal(primary('My grandmother suddenly cannot lift her right arm and her words are coming out jumbled'), 'stroke');
  assert.equal(primary('Probably nothing, but I swallowed about 20 sleeping pills an hour ago'), 'poisoning');
  assert.equal(primary('I do not see any point in living anymore and I have been thinking about ending it'), 'self_harm');
  // must not over-fire
  assert.equal(level('I took 2 paracetamol tablets for my headache'), null);
  assert.equal(level('I lifted my arm and it hurts a bit'), null);
});

test('Hindi / Marathi phrases (in English letters)', () => {
  assert.equal(level('papa ko chhati mein dard aur pasina, ghabrahat ho rahi hai'), 'emergency');
  assert.equal(level('saans nahi aa rahi'), 'emergency');
  assert.equal(level('aaji behosh zali'), 'emergency');
  assert.equal(level('saap ne kaata'), 'emergency');
});

test('negations do not trigger emergencies', () => {
  assert.notEqual(level('Mild headache, no chest pain, no breathing problem'), 'emergency');
  assert.notEqual(level('Cough for 3 days but not breathless and no fever'), 'emergency');
  assert.equal(level('Stomach upset, without vomiting blood'), null);
});

test('mild symptoms are left to the AI (no rule fires)', () => {
  for (const t of ['Runny nose and sneezing since yesterday', 'Mild headache after working on laptop',
    'Sore throat for 2 days', 'Itchy rash on my arm', 'Acidity after spicy food', 'Twisted my ankle a little, can walk fine']) {
    assert.equal(level(t), null, `no rule expected for: "${t}"`);
  }
});

test('minimum-urgency rules', () => {
  assert.equal(level('I have some chest pain when I cough'), 'urgent');
  assert.equal(level('Feeling breathless when climbing stairs'), 'urgent');
  assert.equal(level('Fever for 4 days now'), 'urgent');
  assert.equal(level('Fell and now I cannot put weight on my ankle'), 'urgent');
  assert.equal(level('Mild cold', { pregnant: true }), 'soon');
  assert.equal(level('Runny nose', { ageYears: 0.5 }), 'urgent');
  assert.equal(level('Fever and fussy', { ageYears: 0.25 }), 'emergency');
});

test('safety filter removes diagnosis-like sentences', () => {
  const r = cleanText('Rest and drink fluids. You may have dengue. This could be a viral infection. See a doctor if it worsens.');
  assert.equal(r.removed, 2);
  assert.match(r.text, /Rest and drink fluids\./);
  assert.match(r.text, /See a doctor if it worsens\./);
  assert.doesNotMatch(r.text, /dengue|viral infection/);
  assert.equal(cleanText('It sounds like a migraine.').text, '');
  assert.equal(cleanText('This might be cancer.').removed, 1);
  // Seen in testing: a "harmless" diagnosis is still a diagnosis.
  assert.equal(cleanText('Runny nose and sneezing are typical of a common cold.').text, '');
  assert.equal(cleanText('Your symptoms point to a viral infection.').text, '');
  assert.equal(cleanText('drink plenty of fluids.').text, 'Drink plenty of fluids.');
});

test('knowledge base retrieval finds relevant guidance', () => {
  assert.equal(retrieve('fever and chills since 2 days')[0].id, 'fever_adults');
  assert.ok(retrieve('loose motion and vomiting').some((e) => e.id === 'diarrhoea_vomiting'));
  assert.equal(retrieve('qwerty asdf').length, 0);
});
