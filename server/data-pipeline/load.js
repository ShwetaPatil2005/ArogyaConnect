// Writes the merged hospitals into Supabase. Safe to re-run: hospitals are
// recognised by their source records, and pipeline-owned capability/scheme
// rows are replaced each run. Rows added by hand (source 'manual') and
// hospitals created by bookings are left alone.
const { createClient } = require('@supabase/supabase-js');

const PIPELINE_CAP_SOURCES = ['osm', 'cghs', 'nhp', 'name'];
const PIPELINE_SCHEMES = ['CGHS', 'PMJAY'];
const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

function check(error, what) {
  if (error) throw new Error(`${what}: ${error.message}${error.hint ? ' (' + error.hint + ')' : ''}`);
}

async function selectAll(supabase, table, columns) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select(columns).range(from, from + 999);
    check(error, `read ${table}`);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

function hospitalRow(h) {
  return {
    name: h.name,
    address: h.address,
    location: h.address || (h.pincode ? `Pune ${h.pincode}` : 'Pune'),
    city: 'Pune',
    pincode: h.pincode,
    latitude: h.lat,
    longitude: h.lon,
    phone: h.phone,
    website: h.website,
    ownership: h.ownership || 'unknown',
    total_beds: h.beds,
    emergency_24x7: h.emergency,
    hfr_id: h.hfr_id,
    nabh_accredited: !!h.nabh?.accredited,
    nabh_status: h.nabh?.status || null,
    nabh_accreditation_no: h.nabh?.accreditation_no || null,
    // Display fields from the old schema: no made-up values for imported hospitals.
    rating: null,
    wait_time: null,
    distance: null,
    updated_at: new Date().toISOString(),
  };
}

async function load(hospitals) {
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  // 1. Which merged hospitals already exist (from an earlier run)?
  const existing = await selectAll(supabase, 'hospital_source_records', 'source, source_record_id, hospital_id');
  const idByRecord = new Map(existing.filter((r) => r.hospital_id).map((r) => [`${r.source}|${r.source_record_id}`, r.hospital_id]));
  // If stricter matching split an earlier hospital in two, only the first keeps
  // the old row; the other gets a new one.
  const claimed = new Set();
  for (const h of hospitals) {
    const candidates = h.records.map((r) => idByRecord.get(`${r.source}|${r.source_record_id}`)).filter(Boolean);
    h.id = candidates.find((id) => !claimed.has(id)) || null;
    if (h.id) claimed.add(h.id);
  }

  // 2. Update existing hospitals, insert new ones.
  const toUpdate = hospitals.filter((h) => h.id);
  const toInsert = hospitals.filter((h) => !h.id);
  for (const part of chunk(toUpdate, 500)) {
    const { error } = await supabase.from('hospitals').upsert(part.map((h) => ({ id: h.id, ...hospitalRow(h) })), { onConflict: 'id' });
    check(error, 'update hospitals');
  }
  for (const part of chunk(toInsert, 500)) {
    const { data, error } = await supabase.from('hospitals').insert(part.map(hospitalRow)).select('id');
    check(error, 'insert hospitals');
    // PostgreSQL returns inserted rows in the order they were sent.
    data.forEach((row, i) => { part[i].id = row.id; });
  }

  // 3. Source records (traceability).
  const sourceRows = hospitals.flatMap((h) => h.records.map((r) => ({ hospital_id: h.id, ...r, fetched_at: new Date().toISOString() })));
  // The same source record can appear twice only if a source lists a hospital twice; keep the first.
  const seen = new Set();
  const uniqueSourceRows = sourceRows.filter((r) => { const k = `${r.source}|${r.source_record_id}`; if (seen.has(k)) return false; seen.add(k); return true; });
  for (const part of chunk(uniqueSourceRows, 500)) {
    const { error } = await supabase.from('hospital_source_records').upsert(part, { onConflict: 'source,source_record_id' });
    check(error, 'save source records');
  }

  // Source records from earlier runs that no longer match any hospital.
  const currentKeys = new Set(uniqueSourceRows.map((r) => `${r.source}|${r.source_record_id}`));
  const obsolete = existing.filter((r) => !currentKeys.has(`${r.source}|${r.source_record_id}`));
  for (const r of obsolete) {
    const { error } = await supabase.from('hospital_source_records').delete()
      .eq('source', r.source).eq('source_record_id', r.source_record_id);
    check(error, 'remove obsolete source records');
  }

  // 4. Capabilities and schemes: replace the pipeline's own rows.
  const ids = hospitals.map((h) => h.id);
  for (const part of chunk(ids, 200)) {
    let r = await supabase.from('hospital_capabilities').delete().in('hospital_id', part).in('source', PIPELINE_CAP_SOURCES);
    check(r.error, 'clear capabilities');
    r = await supabase.from('hospital_schemes').delete().in('hospital_id', part).in('scheme', PIPELINE_SCHEMES);
    check(r.error, 'clear schemes');
  }
  const today = new Date().toISOString().slice(0, 10);
  const capRows = hospitals.flatMap((h) => [...h.capabilities.values()].map((c) => ({
    hospital_id: h.id, capability_code: c.code, source: c.source, source_url: c.source_url, confidence: c.confidence, last_checked: today,
  })));
  for (const part of chunk(capRows, 1000)) {
    const { error } = await supabase.from('hospital_capabilities').insert(part);
    check(error, 'insert capabilities');
  }
  const schemeRows = hospitals.flatMap((h) => [...h.schemes.values()].map((s) => ({
    hospital_id: h.id, scheme: s.scheme, details: s.details || null, valid_until: s.valid_until || null, source_url: s.source_url, last_checked: today,
  })));
  for (const part of chunk(schemeRows, 1000)) {
    const { error } = await supabase.from('hospital_schemes').insert(part);
    check(error, 'insert schemes');
  }

  // 5. Hospitals from an earlier run that no longer exist after merging
  //    (e.g. two entries now recognised as one). Never delete one with bookings.
  const currentIds = new Set(ids);
  const stale = [...new Set(existing.map((r) => r.hospital_id))].filter((id) => id && !currentIds.has(id));
  let removed = 0;
  for (const part of chunk(stale, 200)) {
    const { data: booked, error } = await supabase.from('appointments').select('hospital_id').in('hospital_id', part);
    check(error, 'check bookings');
    const keep = new Set(booked.map((b) => b.hospital_id));
    const del = part.filter((id) => !keep.has(id));
    if (del.length) {
      const r = await supabase.from('hospitals').delete().in('id', del);
      check(r.error, 'remove stale hospitals');
      removed += del.length;
    }
  }

  return { updated: toUpdate.length, inserted: toInsert.length, removed, obsoleteSourceRecords: obsolete.length, sourceRecords: uniqueSourceRows.length, capabilities: capRows.length, schemes: schemeRows.length };
}

module.exports = { load };
