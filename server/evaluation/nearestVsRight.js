// "Nearest is not the same as right" — how often is the nearest hospital
// missing what an emergency needs, across Pune?
//
// Method: a grid of points ~1.5 km apart over urban Pune (PMC + PCMC). Points
// with no hospital within 3 km are dropped. For each point and each emergency
// condition we compare the NEAREST hospital with the hospital ArogyaConnect
// ranks first, and find the nearest hospital that lists ALL required facilities.
//
// Fair comparison: most hospitals publish no facility data, so they always look
// "missing". The documented variant compares against the nearest hospital that
// has at least one facility confirmed by an official list.
//
// Two strictness levels:
//   listed    - a facility counts if it is confirmed OR likely (inferred)
//   confirmed - only facilities confirmed by an official list count
// "Missing" always means "not listed in public data", not "proven absent".
//
// Run: npm run eval:nearest
const { saveResult, percentile, pct, round } = require('./lib');
const { rankHospitals, loadData } = require('../services/hospitals/rankingService');

const BOX = { latMin: 18.43, latMax: 18.68, lngMin: 73.74, lngMax: 73.99 };
const STEP = 0.0135; // ~1.5 km

function distanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const x = Math.sin(toRad(lat2 - lat1) / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lon2 - lon1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

async function main() {
  const data = await loadData(true);
  const emergencies = Object.values(data.conditions).filter((c) => c.default_urgency === 'emergency');

  const points = [];
  for (let lat = BOX.latMin; lat <= BOX.latMax; lat += STEP) {
    for (let lng = BOX.lngMin; lng <= BOX.lngMax; lng += STEP) {
      const nearestKm = Math.min(...data.hospitals.map((h) => distanceKm(lat, lng, h.latitude, h.longitude)));
      if (nearestKm <= 3) points.push({ lat, lng });
    }
  }
  console.log(`${points.length} sample points, ${emergencies.length} emergency conditions`);

  const results = [];
  for (const cond of emergencies) {
    const rows = [];
    for (const p of points) {
      // Every hospital ranked for this condition from this point (ids = all, so nothing is cut off).
      const all = (await rankHospitals({ lat: p.lat, lng: p.lng, condition: cond.code, ids: data.hospitals.map((h) => h.id) })).hospitals;
      const total = all[0].match.required_total;
      const nearest = all.reduce((a, b) => (b.distance_km < a.distance_km ? b : a));
      const documented = all.filter((h) => h.data_level === 'documented');
      const nearestDoc = documented.reduce((a, b) => (b.distance_km < a.distance_km ? b : a));
      const best = all[0];
      const fullListed = all.filter((h) => h.match.required_met === total);
      const fullConfirmed = all.filter((h) => h.match.required_confirmed === total);
      const closest = (list) => (list.length ? list.reduce((a, b) => (b.distance_km < a.distance_km ? b : a)) : null);
      const nearestFullListed = closest(fullListed);
      const nearestFullConfirmed = closest(fullConfirmed);
      rows.push({
        nearest_km: nearest.distance_km,
        nearest_met: nearest.match.required_met,
        nearest_confirmed: nearest.match.required_confirmed,
        best_is_nearest: best.id === nearest.id,
        nearest_doc_km: nearestDoc.distance_km,
        nearest_doc_met: nearestDoc.match.required_met,
        best_is_nearest_doc: best.id === nearestDoc.id,
        best_km: best.distance_km,
        best_met: best.match.required_met,
        full_listed_km: nearestFullListed?.distance_km ?? null,
        full_confirmed_km: nearestFullConfirmed?.distance_km ?? null,
        total,
      });
    }

    const n = rows.length;
    const nearestMissing = rows.filter((r) => r.nearest_met < r.total);
    const nearestMissingConfirmed = rows.filter((r) => r.nearest_confirmed < r.total);
    const docMissing = rows.filter((r) => r.nearest_doc_met < r.total);
    const extraDoc = docMissing.filter((r) => r.full_listed_km != null).map((r) => r.full_listed_km - r.nearest_doc_km);
    const extraListed = nearestMissing.filter((r) => r.full_listed_km != null).map((r) => r.full_listed_km - r.nearest_km);
    results.push({
      condition: cond.code,
      name: cond.name,
      required: cond.requirements.filter((r) => r.importance === 'required').map((r) => data.capLabel[r.capability_code]?.label || r.capability_code),
      points: n,
      nearest_missing_pct: pct(nearestMissing.length, n),
      nearest_missing_confirmed_pct: pct(nearestMissingConfirmed.length, n),
      documented: {
        nearest_documented_missing_pct: pct(docMissing.length, n),
        median_km_to_nearest_documented: round(percentile(rows.map((r) => r.nearest_doc_km), 0.5)),
        extra_km_when_missing: { median: round(percentile(extraDoc, 0.5)), p90: round(percentile(extraDoc, 0.9)) },
        top_ranked_differs_pct: pct(rows.filter((r) => !r.best_is_nearest_doc).length, n),
      },
      top_ranked_differs_from_nearest_pct: pct(rows.filter((r) => !r.best_is_nearest).length, n),
      median_km_to_nearest_any: round(percentile(rows.map((r) => r.nearest_km), 0.5)),
      median_km_to_full_match_listed: round(percentile(rows.map((r) => r.full_listed_km), 0.5)),
      median_km_to_full_match_confirmed: round(percentile(rows.map((r) => r.full_confirmed_km), 0.5)),
      extra_km_when_nearest_missing: { median: round(percentile(extraListed, 0.5)), p90: round(percentile(extraListed, 0.9)) },
      full_match_within_5km_pct: pct(rows.filter((r) => r.full_listed_km != null && r.full_listed_km <= 5).length, n),
      full_confirmed_within_5km_pct: pct(rows.filter((r) => r.full_confirmed_km != null && r.full_confirmed_km <= 5).length, n),
    });
    const last = results.at(-1);
    console.log(`  ${cond.code}: nearest any ${last.nearest_missing_pct}% | nearest documented ${last.documented.nearest_documented_missing_pct}% missing, extra ${last.documented.extra_km_when_missing.median} km`);
  }

  const file = saveResult('nearest_vs_right', {
    method: 'Grid ~1.5 km over urban Pune (lat 18.43-18.68, lng 73.74-73.99); points with no hospital within 3 km excluded. "Missing" = not listed in public data.',
    sample_points: points.length,
    hospitals: data.hospitals.length,
    results,
  });
  console.log(`Saved ${file}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
