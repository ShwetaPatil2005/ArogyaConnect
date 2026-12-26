// Removes diagnosis-like sentences from AI output. The triage assistant must
// say HOW URGENT and WHICH SPECIALTY, never "you may have X". This is a second
// line of defence behind the prompt instructions.

// Phrases that introduce a diagnosis.
const DIAGNOSIS_PHRASES = /\b(you (may|might|could|probably|likely) (have|be suffering from|be having)|(this|it) (is|could be|may be|might be|sounds like|looks like|seems like|suggests|indicates)|(likely|probably|possibly) (a|an|due to|caused by)|diagnos(is|ed|e)|consistent with|(typical|indicative|suggestive|characteristic) of|points? to|caused by (a|an)\b|due to (a|an)\b|signs? of (a|an)\b|symptoms? of (a|an)\b)/i;

// Common, low-anxiety illness names still count as a diagnosis.
const COMMON_ILLNESS = /\b(common cold|flu|influenza|viral (infection|fever)|bacterial infection|infection|allergy|allergic rhinitis|sinusitis|gastritis|gastroenteritis|food poisoning|migraine|tension headache|acid reflux|uti|urinary tract infection)\b/i;

// High-anxiety condition names that should never appear in AI triage text.
const BLOCKED_TERMS = /\b(cancer|tumou?r|malignan|leuka?emia|lymphoma|carcinoma|hiv|aids|tuberculosis|\btb\b|meningitis|sepsis|stroke|heart attack|myocardial|aneurysm|brain bleed|haemorrhage|hemorrhage|appendicitis|pneumonia|cirrhosis|kidney failure|heart failure|embolism|thrombosis|multiple sclerosis|parkinson|alzheimer|dementia|epilepsy|diabetes|covid|dengue|malaria|typhoid|jaundice|hepatitis)\b/i;

function splitSentences(text) {
  return String(text || '').match(/[^.!?]+[.!?]*/g) || [];
}

function cleanText(text) {
  let removed = 0;
  const kept = splitSentences(text).filter((s) => {
    const bad = DIAGNOSIS_PHRASES.test(s) || BLOCKED_TERMS.test(s) || COMMON_ILLNESS.test(s);
    if (bad) removed++;
    return !bad;
  });
  const out = kept.join('').trim();
  return { text: out.charAt(0).toUpperCase() + out.slice(1), removed };
}

function cleanList(items) {
  let removed = 0;
  const out = [];
  for (const item of Array.isArray(items) ? items : []) {
    const r = cleanText(item);
    removed += r.removed;
    if (r.text) out.push(r.text);
  }
  return { items: out, removed };
}

module.exports = { cleanText, cleanList };
