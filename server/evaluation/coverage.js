// Data coverage of the Pune hospital database, plus a random sample of
// cross-source matches for the team to check by hand (matching precision).
//
// Run: npm run eval:coverage
// Then open evaluation/results/match_sample.csv, fill the "correct" column with
// Y or N for each row, and run it again: precision is computed from your answers.
const fs = require('fs');
const path = require('path');
const { saveResult, pct, RESULTS_DIR } = require('./lib');
const { loadData } = require('../services/hospitals/rankingService');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const SAMPLE_FILE = path.join(RESULTS_DIR, 'match_sample.csv');
const SAMPLE_SIZE = 50;

async function selectAll(table, columns) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select(columns).range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

function readSampleAnswers() {
  if (!fs.existsSync(SAMPLE_FILE)) return null;
  const lines = fs.readFileSync(SAMPLE_FILE, 'utf8').trim().split(/\r?\n/).slice(1);
  const answers = lines.map((l) => (l.match(/,"?([YNyn])"?\s*$/) || [])[1]).filter(Boolean).map((a) => a.toUpperCase());
  return answers.length ? { checked: answers.length, correct: answers.filter((a) => a === 'Y').length } : null;
}

async function main() {
  const data = await loadData(true);
  const hospitals = data.hospitals;
  const n = hospitals.length;

  const capRows = hospitals.flatMap((h) => [...h.caps.values()].flat());
  const confidences = ['listed', 'verified', 'inferred'].map((c) => [c, capRows.filter((r) => r.confidence === c).length]);
  const perCapability = Object.values(data.capLabel).map((c) => {
    const withAny = hospitals.filter((h) => h.caps.has(c.code));
    const confirmed = withAny.filter((h) => h.caps.get(c.code).some((r) => r.confidence !== 'inferred'));
    return { code: c.code, label: c.label, hospitals_listed: withAny.length, hospitals_confirmed: confirmed.length };
  }).sort((a, b) => b.hospitals_listed - a.hospitals_listed);

  const records = await selectAll('hospital_source_records', 'hospital_id, source, source_record_id, name_in_source, raw');
  const sourceAddress = (r) => r.raw?.address || r.raw?.Address_Original_First_Line || (r.source === 'pmjay' ? '(PM-JAY lists names only)' : '');
  const sourcesPerHospital = new Map();
  for (const r of records) {
    if (!sourcesPerHospital.has(r.hospital_id)) sourcesPerHospital.set(r.hospital_id, new Set());
    sourcesPerHospital.get(r.hospital_id).add(r.source);
  }
  const multi = [...sourcesPerHospital.values()].filter((s) => s.size >= 2).length;
  const bySource = {};
  for (const r of records) bySource[r.source] = (bySource[r.source] || 0) + 1;

  // Matching sample: records from other sources that were merged into a hospital whose
  // main name came from a different source. Fixed seed so the sample is stable.
  if (!fs.existsSync(SAMPLE_FILE)) {
    // Compare each source record with the OpenStreetMap record it was merged into
    // (not the merged hospital, whose address may have been copied from the source).
    const osmByHospital = new Map(records.filter((r) => r.source === 'osm').map((r) => [r.hospital_id, r]));
    const coordsOf = (r) => {
      if (r.source === 'osm') return { lat: r.raw?.lat ?? r.raw?.center?.lat, lng: r.raw?.lon ?? r.raw?.center?.lon };
      const nhp = String(r.raw?.Location_Coordinates || '').split(',').map(Number);
      if (nhp.length === 2 && nhp.every(Number.isFinite)) return { lat: nhp[0], lng: nhp[1] };
      const m = String(r.raw?.mapLink || '').match(/q=(-?[\d.]+),\s*(-?[\d.]+)/);
      return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
    };
    const osmAddress = (r) => {
      const t = r.raw?.tags || {};
      return t['addr:full'] || [t['addr:housenumber'], t['addr:street'], t['addr:suburb'], t['addr:city'], t['addr:postcode']].filter(Boolean).join(', ') || '(no address on OpenStreetMap)';
    };
    const metres = (a, b) => {
      if (!a?.lat || !b?.lat) return '';
      const toRad = (d) => (d * Math.PI) / 180;
      const x = Math.sin(toRad(b.lat - a.lat) / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(toRad(b.lng - a.lng) / 2) ** 2;
      return Math.round(2 * 6371000 * Math.asin(Math.sqrt(x)));
    };

    // Stratified by source so name-only matches (NABH, PM-JAY) are represented. Fixed seed.
    let seed = 42;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const quota = { nhp: 15, cghs: 12, nabh: 12, pmjay: 11 };
    const sample = [];
    for (const [source, k] of Object.entries(quota)) {
      const pool = records.filter((r) => r.source === source && osmByHospital.has(r.hospital_id))
        .map((r) => ({ r, key: rand() })).sort((a, b) => a.key - b.key).slice(0, k).map((x) => x.r);
      sample.push(...pool);
    }
    const lines = ['source,name_in_source,address_in_source,osm_name,osm_address,distance_m,correct'];
    for (const r of sample) {
      const osm = osmByHospital.get(r.hospital_id);
      lines.push([r.source, r.name_in_source, sourceAddress(r), osm.name_in_source, osmAddress(osm), metres(coordsOf(r), coordsOf(osm)), ''].map(csvCell).join(','));
    }
    fs.mkdirSync(RESULTS_DIR, { recursive: true });
    fs.writeFileSync(SAMPLE_FILE, lines.join('\n') + '\n');
    console.log(`Wrote ${sample.length} matches to check by hand: ${SAMPLE_FILE}`);
  }
  const answers = readSampleAnswers();

  const result = {
    hospitals: n,
    with_coordinates: pct(hospitals.filter((h) => h.latitude != null).length, n),
    with_phone_pct: pct(hospitals.filter((h) => h.phone).length, n),
    with_address_pct: pct(hospitals.filter((h) => h.address).length, n),
    with_any_capability_pct: pct(hospitals.filter((h) => h.caps.size > 0).length, n),
    with_confirmed_capability_pct: pct(hospitals.filter((h) => [...h.caps.values()].flat().some((r) => r.confidence !== 'inferred')).length, n),
    in_two_or_more_sources_pct: pct(multi, n),
    nabh_accredited: hospitals.filter((h) => h.nabh_accredited).length,
    nabh_any_status: hospitals.filter((h) => h.nabh_status).length,
    schemes: { CGHS: hospitals.filter((h) => h.schemes.some((s) => s.scheme === 'CGHS')).length, PMJAY: hospitals.filter((h) => h.schemes.some((s) => s.scheme === 'PMJAY')).length },
    capability_rows: capRows.length,
    capability_rows_by_confidence: Object.fromEntries(confidences),
    source_records: bySource,
    per_capability: perCapability,
    matching_precision: answers
      ? { checked: answers.checked, correct: answers.correct, precision_pct: pct(answers.correct, answers.checked) }
      : { note: `Not checked yet — fill the "correct" column (Y/N) in ${path.basename(SAMPLE_FILE)} and rerun.` },
  };
  const file = saveResult('coverage', result);
  console.log(JSON.stringify({ ...result, per_capability: `${perCapability.length} capabilities` }, null, 1));
  console.log(`Saved ${file}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
