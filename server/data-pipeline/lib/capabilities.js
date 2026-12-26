// Maps the specialty / facility wording used by each source onto our
// capability codes (see table public.capabilities in 002_pune_hospital_data.sql).
//
// confidence:
//   listed   - the source states it directly (e.g. CGHS empanelled for Neurology)
//   inferred - derived indirectly (e.g. CGHS cardiology packages include angioplasty,
//              so a cath lab is very likely; or the word "ICU" in a hospital's name)

// --- CGHS: exact specialty names from the CGHS empanelment API -------------
const CGHS = {
  'Critical Care': [['icu', 'listed']],
  'General Surgery': [['general_surgery', 'listed'], ['operation_theatre', 'inferred']],
  'Orthopaedics': [['orthopedics', 'listed']],
  'Cardiology': [['cardiology', 'listed'], ['cath_lab', 'inferred']],
  'Cardiovascular And Cardiac Surgery': [['cardiac_surgery', 'listed'], ['cath_lab', 'inferred']],
  'Cardio-thoracic & Vascular surgery': [['cardiac_surgery', 'listed']],
  'Nephrology And Urology': [['nephrology', 'listed'], ['urology', 'listed'], ['dialysis', 'inferred']],
  'Urology': [['urology', 'listed']],
  'Ophthalmology': [['ophthalmology', 'listed']],
  'Medical Gastroenterology': [['gastroenterology', 'listed']],
  'Abdomen/GI Surgery': [['gastroenterology', 'listed'], ['general_surgery', 'listed']],
  'Neurology': [['neurology', 'listed']],
  'Neuro-Surgery': [['neurosurgery', 'listed']],
  'Neuro Surgery': [['neurosurgery', 'listed']],
  'Interventional Neuroradiology': [['neurology', 'listed']],
  'Pulmonology': [['pulmonology', 'listed']],
  'ENT': [['ent', 'listed']],
  'Otorhinolaryngology': [['ent', 'listed']],
  'Head and Neck Surgery': [['ent', 'listed']],
  'Obstetrics And Gynaecology': [['obstetrics', 'listed']],
  'Paediatric Surgery': [['pediatrics', 'listed']],
  'Paediatric Medical management': [['pediatrics', 'listed']],
  'Neo-natal care Packages': [['nicu', 'listed'], ['pediatrics', 'listed']],
  'Chemotherapy': [['oncology', 'listed']],
  'Surgical Oncology': [['oncology', 'listed']],
  'Medical Oncology': [['oncology', 'listed']],
  'Radiotherapy': [['oncology', 'listed']],
  'Burns And Plastic Surgery': [['burns_unit', 'listed'], ['plastic_surgery', 'listed']],
  'Plastic & reconstructive Surgery': [['plastic_surgery', 'listed']],
  'Radiology': [['ct_scan', 'inferred']],
  'Blood Component Charges': [['blood_bank', 'inferred']],
  'Emergency Room Packages': [['emergency_24x7', 'listed']],
  'Emergency Room Packages (Care requiring less than 12 hrs stay)': [['emergency_24x7', 'listed']],
  'Polytrauma': [['trauma_centre', 'inferred']],
  'General Medicine': [['general_medicine', 'listed']],
  'Ambulance Services': [['ambulance', 'listed']],
  'Mental Disorders Packages': [['psychiatry', 'listed']],
  'Behavioural Therapy': [['psychiatry', 'listed']],
};

// CGHS "specialties" that alone do NOT make a facility a hospital
// (labs, dental clinics, wellness centres).
const CGHS_NON_HOSPITAL = new Set([
  'Dentistry', 'Radiology', 'Laboratory Medicine', 'Physiotherapy', 'Ayurveda', 'Yoga',
  'Naturopathy', 'Annual Health Check-up', 'Oral & Maxillofacial Surgery', 'Consultation',
  'Biopsies', 'Oncology Investigations', 'Nuclear Medicine', 'Radio-Isotope Therapy',
]);

function fromCghs(specialities) {
  const out = [];
  for (const s of specialities) for (const pair of CGHS[s] || []) out.push(pair);
  return out;
}

// --- Free text (OSM healthcare:speciality tags, NHP specialties, names) ----
// Order matters: more specific patterns first.
const KEYWORDS = [
  [/orthodont|dental|dentist|dentistry/, null],                 // dental - ignore
  [/neuro.?surg/, 'neurosurgery'],
  [/neuro/, 'neurology'],
  [/cardiothoracic|cardiac.?surg|cardiovascular/, 'cardiac_surgery'],
  [/cardio|heart/, 'cardiology'],
  [/ortho|joint.?repl|arthroscop|spine/, 'orthopedics'],
  [/gyn|obstet|maternity|prasuti/, 'obstetrics'],
  [/neonat|nicu/, 'nicu'],
  [/paediat|pediat|child|bal ?rugnalaya/, 'pediatrics'],
  [/oncol|cancer/, 'oncology'],
  [/gastro|hepat|liver/, 'gastroenterology'],
  [/pulmon|chest|asthma|respirat/, 'pulmonology'],
  [/nephro|kidney/, 'nephrology'],
  [/dialysis/, 'dialysis'],
  [/urolog/, 'urology'],
  [/psychiat|mental/, 'psychiatry'],
  [/ophthalm|\beye\b|cataract|lasik|netralaya/, 'ophthalmology'],
  [/otolaryng|\bent\b|\bear\b|\bnose\b/, 'ent'],
  [/burn/, 'burns_unit'],
  [/plastic/, 'plastic_surgery'],
  [/trauma|accident/, 'trauma_centre'],
  [/intensive|\bicu\b|critical/, 'icu'],
  [/internal|general.?medicine|general.?physician|family.?medicine/, 'general_medicine'],
  [/surg/, 'general_surgery'],
  [/emergency|casualty/, 'emergency_24x7'],
  [/blood.?bank/, 'blood_bank'],
  [/\bct\b|ct.?scan/, 'ct_scan'],
  [/\bmri\b/, 'mri'],
];

function fromText(text) {
  const found = new Set();
  for (const part of String(text || '').toLowerCase().split(/[;,/|]+/)) {
    const p = part.replace(/_/g, ' ').trim();
    if (!p) continue;
    for (const [re, code] of KEYWORDS) {
      if (re.test(p)) { if (code) found.add(code); break; }
    }
  }
  return [...found];
}

// Hospital names in India often say what the hospital has:
// "XYZ Accident & Multispeciality Hospital and ICU", "ABC Children's Hospital".
const NAME_PATTERNS = [
  [/\bicu\b|critical care/i, 'icu'],
  [/accident|trauma/i, 'trauma_centre'],
  [/heart|cardiac|cardio/i, 'cardiology'],
  [/maternity|nursing home.*gyn|women'?s hospital/i, 'obstetrics'],
  [/children|child|paediatric|pediatric|bal rugnalaya/i, 'pediatrics'],
  [/cancer|oncology/i, 'oncology'],
  [/kidney|nephro|dialysis/i, 'nephrology'],
  [/\beye\b|netralaya|eye hospital/i, 'ophthalmology'],
  [/ortho|bone|joint/i, 'orthopedics'],
  [/neuro|brain/i, 'neurology'],
  [/burns?\b/i, 'burns_unit'],
];

function fromName(name) {
  const out = new Set();
  for (const [re, code] of NAME_PATTERNS) if (re.test(name || '')) out.add(code);
  return [...out];
}

module.exports = { fromCghs, fromText, fromName, CGHS_NON_HOSPITAL };
