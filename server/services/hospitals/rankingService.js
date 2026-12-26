// Condition-aware hospital ranking on the Pune hospital database.
//
// For a condition (e.g. heart_attack) each hospital is scored on:
//   * capability match - required facilities first, then preferred ones.
//       confirmed (an official list says so, or verified)  = full credit
//       likely    (inferred from map tags, names, related specialties) = partial credit
//       not listed (no public data) = no credit - but NEVER shown as "does not have"
//   * distance - matters more in emergencies (golden hour)
//   * quality - NABH accreditation
// Without a condition or specialty, hospitals are simply sorted by distance.
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const PUNE_CENTRE = { lat: 18.5204, lng: 73.8567, label: 'Central Pune' };
const CACHE_MS = 10 * 60 * 1000;

const SOURCE_LABELS = {
  cghs: 'CGHS empanelment list',
  nhp: 'National Hospital Directory',
  osm: 'OpenStreetMap',
  name: "hospital's name",
  nabh: 'NABH',
  pmjay: 'PM-JAY list',
  manual: 'verified by ArogyaConnect',
};

let cache = null;

function distanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

async function selectAll(table, columns, filter) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    let q = supabase.from(table).select(columns).range(from, from + 999);
    if (filter) q = filter(q);
    const { data, error } = await q;
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

// Loads hospitals + reference data into memory (about 1,000 rows; refreshed every 10 min).
async function loadData(force = false) {
  if (!force && cache && Date.now() - cache.loadedAt < CACHE_MS) return cache;

  const [hospitals, caps, schemes, capabilities, conditions, requirements] = await Promise.all([
    selectAll('hospitals',
      'id, name, address, pincode, latitude, longitude, phone, website, ownership, emergency_24x7, nabh_accredited, nabh_status, nabh_accreditation_no, hfr_id',
      (q) => q.not('latitude', 'is', null)),
    selectAll('hospital_capabilities', 'hospital_id, capability_code, source, source_url, confidence'),
    selectAll('hospital_schemes', 'hospital_id, scheme, valid_until, details'),
    selectAll('capabilities', 'code, label, category'),
    selectAll('conditions', 'code, name, description, default_urgency'),
    selectAll('condition_requirements', 'condition_code, capability_code, importance'),
  ]);

  const capLabel = Object.fromEntries(capabilities.map((c) => [c.code, c]));
  const byHospital = new Map(hospitals.map((h) => [h.id, { ...h, caps: new Map(), schemes: [] }]));

  for (const c of caps) {
    const h = byHospital.get(c.hospital_id);
    if (!h) continue;
    if (!h.caps.has(c.capability_code)) h.caps.set(c.capability_code, []);
    h.caps.get(c.capability_code).push(c);
  }
  for (const s of schemes) byHospital.get(s.hospital_id)?.schemes.push(s);

  const reqByCondition = {};
  for (const r of requirements) (reqByCondition[r.condition_code] ||= []).push(r);

  cache = {
    loadedAt: Date.now(),
    hospitals: [...byHospital.values()],
    capLabel,
    conditions: Object.fromEntries(conditions.map((c) => [c.code, { ...c, requirements: reqByCondition[c.code] || [] }])),
  };
  return cache;
}

// confirmed > likely > not_listed for one capability at one hospital.
function capabilityStatus(h, code) {
  const rows = h.caps.get(code);
  if (!rows || !rows.length) {
    // The emergency_24x7 column can also come from OSM's emergency=yes tag.
    if (code === 'emergency_24x7' && h.emergency_24x7) return { status: 'likely', sources: ['osm'] };
    return { status: 'not_listed', sources: [] };
  }
  const confirmed = rows.filter((r) => r.confidence === 'listed' || r.confidence === 'verified');
  return {
    status: confirmed.length ? 'confirmed' : 'likely',
    sources: [...new Set((confirmed.length ? confirmed : rows).map((r) => r.source))],
  };
}

const sourceText = (sources) => sources.map((s) => SOURCE_LABELS[s] || s).join(', ');

function describeHospital(h, data, distance) {
  const capabilities = [...h.caps.keys()]
    .map((code) => {
      const st = capabilityStatus(h, code);
      const meta = data.capLabel[code] || { label: code, category: 'facility' };
      return { code, label: meta.label, category: meta.category, status: st.status, source: sourceText(st.sources) };
    })
    .sort((a, b) => (a.status === b.status ? a.label.localeCompare(b.label) : a.status === 'confirmed' ? -1 : 1));

  return {
    id: h.id,
    name: h.name,
    address: h.address,
    pincode: h.pincode,
    lat: h.latitude,
    lng: h.longitude,
    phone: h.phone,
    website: h.website,
    ownership: h.ownership,
    hfr_id: h.hfr_id,
    distance_km: distance == null ? null : Math.round(distance * 10) / 10,
    emergency_24x7: capabilityStatus(h, 'emergency_24x7').status !== 'not_listed',
    nabh: { accredited: !!h.nabh_accredited, status: h.nabh_status, accreditation_no: h.nabh_accreditation_no },
    schemes: h.schemes.map((s) => ({ scheme: s.scheme, valid_until: s.valid_until })),
    capabilities,
    data_level: capabilities.some((c) => c.status === 'confirmed') ? 'documented'
      : capabilities.length ? 'partial' : 'unknown',
  };
}

/**
 * @param {object} p
 * @param {number} [p.lat] @param {number} [p.lng]
 * @param {string} [p.condition]  condition code, e.g. 'heart_attack'
 * @param {string} [p.specialty]  capability code, e.g. 'cardiology'
 * @param {string} [p.q]          name search
 * @param {string} [p.scheme]     'PMJAY' | 'CGHS'
 * @param {boolean} [p.nabh]      NABH-accredited only
 * @param {number[]} [p.ids]      only these hospitals (compare page)
 * @param {number} [p.limit]
 */
async function rankHospitals(p = {}) {
  const data = await loadData();
  let hasPoint = Number.isFinite(p.lat) && Number.isFinite(p.lng);
  // ArogyaConnect covers Pune District. A point far outside it (e.g. a laptop whose
  // network is located in another city) falls back to central Pune, and says so.
  const outsideCoverage = hasPoint && distanceKm(p.lat, p.lng, PUNE_CENTRE.lat, PUNE_CENTRE.lng) > 90;
  if (outsideCoverage) hasPoint = false;
  const origin = hasPoint ? { lat: p.lat, lng: p.lng } : PUNE_CENTRE;

  const condition = p.condition ? data.conditions[p.condition] : null;
  let required = [];
  let preferred = [];
  if (condition) {
    required = condition.requirements.filter((r) => r.importance === 'required').map((r) => r.capability_code);
    preferred = condition.requirements.filter((r) => r.importance === 'preferred').map((r) => r.capability_code);
  }
  if (p.specialty && data.capLabel[p.specialty] && !required.includes(p.specialty)) required.push(p.specialty);
  const emergency = condition?.default_urgency === 'emergency';
  const ranked = required.length > 0;

  // Weights (sum to 100). Emergencies weigh travel time more.
  const W = emergency ? { req: 55, pref: 5, dist: 32, nabh: 8 } : { req: 55, pref: 10, dist: 22, nabh: 13 };
  const distScale = emergency ? 6 : 10; // km at which the distance score falls to ~37%

  const q = (p.q || '').trim().toLowerCase();
  const idSet = p.ids?.length ? new Set(p.ids) : null;

  const results = [];
  for (const h of data.hospitals) {
    if (idSet && !idSet.has(h.id)) continue;
    if (q && !h.name.toLowerCase().includes(q) && !(h.address || '').toLowerCase().includes(q)) continue;
    if (p.scheme && !h.schemes.some((s) => s.scheme === p.scheme)) continue;
    if (p.nabh && !h.nabh_accredited) continue;

    const d = distanceKm(origin.lat, origin.lng, h.latitude, h.longitude);
    const reqStatus = required.map((code) => ({ code, label: data.capLabel[code]?.label || code, ...capabilityStatus(h, code) }));
    const prefStatus = preferred.map((code) => ({ code, label: data.capLabel[code]?.label || code, ...capabilityStatus(h, code) }));
    const credit = (s) => (s.status === 'confirmed' ? 1 : s.status === 'likely' ? 0.6 : 0);

    const reqScore = required.length ? reqStatus.reduce((a, s) => a + credit(s), 0) / required.length : 0;
    const prefScore = preferred.length ? prefStatus.reduce((a, s) => a + credit(s), 0) / preferred.length : 0;
    const distScore = Math.exp(-d / distScale);
    const nabhScore = h.nabh_accredited ? 1 : h.nabh_status ? 0.3 : 0;

    const score = ranked
      ? W.req * reqScore + W.pref * prefScore + W.dist * distScore + W.nabh * nabhScore
      : 100 * distScore;

    const reasons = [];
    for (const s of reqStatus) {
      if (s.status === 'confirmed') reasons.push({ type: 'confirmed', text: `${s.label} — ${sourceText(s.sources)}` });
      else if (s.status === 'likely') reasons.push({ type: 'likely', text: `${s.label} (likely — ${sourceText(s.sources)})` });
      else reasons.push({ type: 'not_listed', text: `${s.label}: not listed in public data` });
    }
    if (h.nabh_accredited) reasons.push({ type: 'quality', text: 'NABH accredited' });

    results.push({
      ...describeHospital(h, data, d),
      score: Math.round(score),
      match: ranked ? {
        required: reqStatus.map(({ code, label, status, sources }) => ({ code, label, status, source: sourceText(sources) })),
        preferred: prefStatus.map(({ code, label, status, sources }) => ({ code, label, status, source: sourceText(sources) })),
        required_met: reqStatus.filter((s) => s.status !== 'not_listed').length,
        required_confirmed: reqStatus.filter((s) => s.status === 'confirmed').length,
        required_total: required.length,
      } : null,
      reasons,
    });
  }

  results.sort((a, b) => b.score - a.score || a.distance_km - b.distance_km);

  // "Nearest is not the same as right": compare the closest hospital with the best match.
  let insight = null;
  if (ranked && results.length > 1 && !idSet) {
    const nearest = results.reduce((a, b) => (b.distance_km < a.distance_km ? b : a));
    const best = results[0];
    if (nearest.id !== best.id && nearest.match.required_met < best.match.required_met) {
      insight = {
        nearest: { id: nearest.id, name: nearest.name, distance_km: nearest.distance_km, required_met: nearest.match.required_met },
        best: { id: best.id, name: best.name, distance_km: best.distance_km, required_met: best.match.required_met },
        required_total: best.match.required_total,
      };
    }
  }

  const limit = Math.min(Math.max(Number(p.limit) || 30, 1), 100);
  return {
    origin: { lat: origin.lat, lng: origin.lng, label: hasPoint ? (p.label || 'Your location') : PUNE_CENTRE.label, is_default: !hasPoint, outside_coverage: outsideCoverage },
    condition: condition ? { code: condition.code, name: condition.name, urgency: condition.default_urgency } : null,
    specialty: p.specialty && data.capLabel[p.specialty] ? { code: p.specialty, label: data.capLabel[p.specialty].label } : null,
    requirements: ranked ? {
      required: required.map((c) => ({ code: c, label: data.capLabel[c]?.label || c })),
      preferred: preferred.map((c) => ({ code: c, label: data.capLabel[c]?.label || c })),
    } : null,
    ranking: ranked ? 'capability' : 'distance',
    insight,
    total: results.length,
    hospitals: results.slice(0, idSet ? results.length : limit),
  };
}

async function getHospital(id) {
  const data = await loadData();
  const h = data.hospitals.find((x) => x.id === id);
  if (!h) return null;
  const { data: records } = await supabase.from('hospital_source_records')
    .select('source, name_in_source, source_url, fetched_at').eq('hospital_id', id);
  return {
    ...describeHospital(h, data, null),
    sources: (records || []).map((r) => ({ source: SOURCE_LABELS[r.source] || r.source, name_in_source: r.name_in_source, url: r.source_url, fetched_at: r.fetched_at })),
  };
}

async function getMeta() {
  const data = await loadData();
  return {
    conditions: Object.values(data.conditions).map(({ code, name, description, default_urgency }) => ({ code, name, description, urgency: default_urgency })),
    specialties: Object.values(data.capLabel).filter((c) => c.category === 'specialty').map(({ code, label }) => ({ code, label }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    hospital_count: data.hospitals.length,
  };
}

module.exports = { rankHospitals, getHospital, getMeta, loadData, PUNE_CENTRE };
