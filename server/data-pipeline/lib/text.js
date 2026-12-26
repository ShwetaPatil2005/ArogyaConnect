// Name normalisation, fuzzy similarity and distance helpers used for
// matching the same hospital across different source lists.

// Words that say nothing about WHICH hospital it is.
const STOPWORDS = new Set([
  'hospital', 'hospitals', 'hosp', 'hospitral', 'the', 'and', 'pvt', 'private', 'ltd', 'limited',
  'llp', 'multispeciality', 'multispecialty', 'multi', 'speciality', 'specialty', 'specialities',
  'super', 'superspeciality', 'superspecialty', 'centre', 'center', 'clinic', 'nursing', 'home',
  'icu', 'and', 'research', 'medical', 'healthcare', 'dr', 'pune', 'maharashtra',
  'unit', 'of', 'a', 'cum', 'iality', 'spec',
  // Marathi / Hindi: "hospital", "hospital (rugnalaya)", "clinic", "Pune"
  'हॉस्पिटल', 'हॉस्पीटल', 'रुग्णालय', 'दवाखाना', 'क्लिनिक', 'पुणे',
]);

function normalizeName(name) {
  if (!name) return '';
  return String(name)
    .toLowerCase()
    .replace(/&/g, ' and ')
    // keep letters of any script (Devanagari names are common in Pune) and digits
    .replace(/[^\p{L}\p{M}\p{N} ]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOPWORDS.has(w))
    .join(' ')
    .trim();
}

function bigrams(s) {
  const t = s.replace(/\s+/g, '');
  const out = new Map();
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2);
    out.set(g, (out.get(g) || 0) + 1);
  }
  return out;
}

// Sorensen-Dice similarity on character bigrams: 0 (different) .. 1 (same).
// Tolerates typos like "Hospitral" or "Multispec Iality".
function nameSimilarity(a, b) {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const A = bigrams(na);
  const B = bigrams(nb);
  let overlap = 0;
  let total = 0;
  for (const [g, c] of A) { total += c; if (B.has(g)) overlap += Math.min(c, B.get(g)); }
  for (const c of B.values()) total += c;
  return total ? (2 * overlap) / total : 0;
}

// True when every distinctive word of the shorter name appears in the longer one:
// "Manipal Hospital" vs "Manipal Hospitals Kharadi",
// "Ruby Hall Clinic" vs "Grant Medical Foundation Ruby Hall Clinic".
// Returns the shorter name's words when contained (so callers can be stricter
// about one-word names like "Shree"), otherwise null.
function nameContained(a, b) {
  const ta = normalizeName(a).split(' ').filter(Boolean);
  const tb = normalizeName(b).split(' ').filter(Boolean);
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  if (!short.length || short.join('').length < 5) return null;
  const set = new Set(long);
  return short.every((w) => set.has(w)) ? short : null;
}

// A dental college/clinic is never the same place as a general hospital.
function sameKind(a, b) {
  const dental = (s) => /dental|dentist/i.test(s || '');
  return dental(a) === dental(b);
}

function distanceMeters(lat1, lon1, lat2, lon2) {
  if ([lat1, lon1, lat2, lon2].some((v) => v == null || Number.isNaN(v))) return Infinity;
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

// Rough bounding box for Pune District - used to reject bad coordinates
// (NABH, for example, places some Pune hospitals in Haryana).
function inPuneDistrict(lat, lon) {
  return lat >= 17.8 && lat <= 19.5 && lon >= 73.3 && lon <= 75.2;
}

function clean(v) {
  if (v == null) return null;
  const s = String(v).replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim();
  return s === '' || s === '0' || s.toUpperCase() === 'NA' ? null : s;
}

function extractPincode(text) {
  const m = String(text || '').match(/\b(4[01]\d{4})\b/);
  return m ? m[1] : null;
}

module.exports = { normalizeName, nameSimilarity, nameContained, sameKind, distanceMeters, inPuneDistrict, clean, extractPincode };
