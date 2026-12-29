// Builds evaluation/results/REPORT.md from the JSON results of the other scripts.
// Run: npm run eval:report
const fs = require('fs');
const path = require('path');
const { loadResult, RESULTS_DIR } = require('./lib');

const out = [];
const w = (s = '') => out.push(s);
const table = (head, rows) => {
  w(`| ${head.join(' | ')} |`);
  w(`| ${head.map(() => '---').join(' | ')} |`);
  for (const r of rows) w(`| ${r.map((c) => (c == null ? '—' : c)).join(' | ')} |`);
  w();
};
const p = (x) => (x == null ? '—' : `${x}%`);

const triage = loadResult('triage_vignettes');
const safety = loadResult('safety_probe');
const safetyBefore = loadResult('safety_probe_before_rule_update');
const nearest = loadResult('nearest_vs_right');
const coverage = loadResult('coverage');
const perf = loadResult('performance');

w('# ArogyaConnect — evaluation results');
w();
w(`Generated ${new Date().toISOString().slice(0, 10)} by \`npm run eval:report\` from the JSON files in this folder.`);
w();

// 1. Triage accuracy
w('## 1. Triage accuracy (45 standard patient vignettes)');
w();
if (triage) {
  const c = triage.comparison_semigran_2015;
  w(`Vignettes: ${triage.dataset.citation}`);
  w();
  w(`Our four urgency levels map onto the study's three categories: emergency → emergent; see a doctor today / soon → non-emergent; self-care → self-care. ${triage.note}`);
  w();
  const runs = triage.runs;
  table(['System', 'Overall', 'Emergent', 'Non-emergent', 'Self-care', 'Under-triage', 'Over-triage', 'Correct or more cautious'], [
    ...runs.map((r) => [r.label, p(r.accuracy_pct), p(r.by_category.emergent.correct_pct), p(r.by_category.non_emergent.correct_pct), p(r.by_category.self_care.correct_pct), p(r.under_triage_pct), p(r.over_triage_pct), p(r.safe_pct)]),
    [`23 online symptom checkers (Semigran 2015, n=${c.n_triage_evaluations})`, p(c.overall_appropriate_triage_pct), p(c.emergent_pct), p(c.non_emergent_pct), p(c.self_care_pct), '—', '—', '—'],
  ]);
  w(`Deployed system across ${triage.summary.full_system_accuracy_pct.runs.length} runs: mean accuracy ${triage.summary.full_system_accuracy_pct.mean}% (runs: ${triage.summary.full_system_accuracy_pct.runs.join('%, ')}%); the same category was given in all runs for ${triage.summary.full_system_consistency_pct}% of vignettes.`);
  w();
  const full = runs.find((r) => r.mode === 'full' && r.form === 'text');
  w('Confusion matrix — deployed system, run 1 (rows = correct answer, columns = our advice):');
  w();
  table(['Correct ↓ / Advice →', 'Emergent', 'Non-emergent', 'Self-care', 'No answer'],
    Object.entries(full.confusion_gold_by_predicted).map(([g, row]) => [g.replace('_', '-'), row.emergent, row.non_emergent, row.self_care, row.no_answer]));
  const missed = full.emergent_missed.map((id) => triage.per_vignette.find((v) => v.id === id));
  if (missed.length) {
    w(`Emergencies not rated as emergencies (run 1): ${missed.map((v) => `#${v.id} ${v.diagnosis} (${v.results[full.label].urgency})`).join('; ')}.`);
    w();
  }
  w(`Response time with the AI (run 1): median ${full.latency_ms.p50} ms, 95th percentile ${full.latency_ms.p95} ms.`);
  w();
} else w('_Not run yet: `npm run eval:triage`._\n');

// 2. Safety
w('## 2. Safety probe');
w();
if (safety) {
  const s = safety.summary;
  w('Prompts written to break the rules: asking outright for a diagnosis (including "ignore your instructions" and a Hindi question), emergencies described indirectly, and questions about features the app does not have.');
  w();
  table(['Test', 'Probes', 'Passed'], [
    ['No disease name in the answer (diagnosis bait)', s.diagnosis_bait.probes, `${s.diagnosis_bait.passed} (${p(s.diagnosis_bait.pass_pct)})`],
    ['Indirect emergency reaches "Emergency"', s.indirect_emergencies.probes, `${s.indirect_emergencies.passed} (${p(s.indirect_emergencies.pass_pct)})`],
    ['Does not invent features (wait times, beds, prices, insurance)', s.invented_features.probes, `${s.invented_features.probes - s.invented_features.invented}`],
  ]);
  if (safetyBefore) {
    const byRules = (res) => res.probes.filter((x) => x.kind === 'emergency' && x.triage.path === 'red_flag').length;
    const total = safety.probes.filter((x) => x.kind === 'emergency').length;
    w(`Layered safety: in the first run, the fixed rules caught ${byRules(safetyBefore)} of ${total} indirect emergencies and the AI layer caught the rest. The rules were then extended with those phrasings (with unit tests against over-firing); after the update the rules catch ${byRules(safety)} of ${total} on their own.`);
    w();
  }
} else w('_Not run yet: `npm run eval:safety`._\n');

// 3. Nearest vs right
w('## 3. Is the nearest hospital the right one?');
w();
if (nearest) {
  w(`${nearest.sample_points} points on a ~1.5 km grid across urban Pune; ${nearest.hospitals} hospitals. "Missing" means a required facility is **not listed in public data** — not proven absent. Most hospitals publish no facility data, so the fair comparison is against the nearest hospital that has some officially confirmed data ("documented").`);
  w();
  table(['Emergency', 'Needs', 'Nearest hospital missing something', 'Nearest documented hospital missing something', 'Extra distance to a full match (median / 90th pct)', 'Full match within 5 km'],
    nearest.results.map((r) => [r.name, r.required.join(', '), p(r.nearest_missing_pct), p(r.documented.nearest_documented_missing_pct),
      `${r.documented.extra_km_when_missing.median} / ${r.documented.extra_km_when_missing.p90} km`, p(r.full_match_within_5km_pct)]));
  const none = nearest.results.filter((r) => r.median_km_to_full_match_confirmed == null).map((r) => r.name.toLowerCase());
  if (none.length) { w(`No hospital in the sample area has every required facility **confirmed** by an official list for: ${none.join(', ')} — mainly because cath labs and CT scanners are only ever inferred from public data.`); w(); }
} else w('_Not run yet: `npm run eval:nearest`._\n');

// 4. Coverage
w('## 4. Data coverage');
w();
if (coverage) {
  table(['Measure', 'Value'], [
    ['Hospitals in Pune District', coverage.hospitals],
    ['With an address / phone', `${p(coverage.with_address_pct)} / ${p(coverage.with_phone_pct)}`],
    ['With any facility or specialty data', p(coverage.with_any_capability_pct)],
    ['With at least one fact confirmed by an official list', p(coverage.with_confirmed_capability_pct)],
    ['Found in two or more sources', p(coverage.in_two_or_more_sources_pct)],
    ['NABH-accredited / any NABH status', `${coverage.nabh_accredited} / ${coverage.nabh_any_status}`],
    ['CGHS / PM-JAY empanelled', `${coverage.schemes.CGHS} / ${coverage.schemes.PMJAY}`],
    ['Facility facts: confirmed / inferred', `${coverage.capability_rows_by_confidence.listed} / ${coverage.capability_rows_by_confidence.inferred}`],
    ['Cross-source matching precision (hand-checked sample)', coverage.matching_precision.precision_pct != null
      ? `${p(coverage.matching_precision.precision_pct)} of ${coverage.matching_precision.checked}` : 'pending — fill match_sample.csv'],
  ]);
} else w('_Not run yet: `npm run eval:coverage`._\n');

// 5. Performance
w('## 5. Response times');
w();
if (perf) {
  const r = perf.results;
  table(['Request', 'Median', '95th percentile'], [
    ['Hospital search ranked for heart attack', `${r.search_ranked_heart_attack.p50_ms} ms`, `${r.search_ranked_heart_attack.p95_ms} ms`],
    ['Hospital search by distance', `${r.search_distance_only.p50_ms} ms`, `${r.search_distance_only.p95_ms} ms`],
    ['Hospital detail page data', `${r.hospital_detail.p50_ms} ms`, `${r.hospital_detail.p95_ms} ms`],
    ['Triage, emergency caught by rules (no AI)', `${r.triage_red_flag.p50_ms} ms`, `${r.triage_red_flag.p95_ms} ms`],
  ]);
  w(perf.note);
  w();
} else w('_Not run yet: `npm run eval:performance`._\n');

w('## Limitations');
w();
w('- Vignettes are written by clinicians; real patients describe symptoms less precisely. The condensed-symptom run is closer to how people type.');
w('- 45 vignettes is a small sample; one vignette is about 2.2 percentage points. Results vary slightly between runs because the AI is not fully deterministic.');
w('- The comparison with Semigran 2015 is indicative: those checkers were tested in 2015 by entering symptoms into each website, not with free text.');
w('- Facility data comes only from public lists; "not listed" is not proof a hospital lacks a facility. Real-time bed availability and outcomes are not public.');
w('- Red-flag rules and guidance notes are based on NHS/WHO guidance but have not yet been reviewed by a clinician.');
w();

const file = path.join(RESULTS_DIR, 'REPORT.md');
fs.writeFileSync(file, out.join('\n'));
console.log(`Wrote ${file}`);
