// Triage accuracy on the 45 standardized patient vignettes of
// Semigran et al., BMJ 2015;351:h3480 (15 emergent, 15 non-emergent, 15 self-care).
// Vignettes: data/semigran_vignettes.json (verbatim from the paper's appendix, CC BY-NC 4.0).
//
// Modes (ablation — what each safety layer contributes):
//   rules_only  red-flag + minimum-urgency rules alone; no match -> "soon"
//   ai_only     the AI alone, with the rules switched off
//   full        the system as deployed (rules first, then AI, rules set a floor)
// "full" runs 3 times to measure consistency, and once more on the paper's
// condensed symptom lists ("simplified" inputs).
//
// Our 4 urgency levels map onto the paper's 3 categories:
//   emergency -> emergent · urgent, soon -> non-emergent · self_care -> self-care
// Under-triage = advice LESS urgent than the gold standard (the unsafe error).
//
// Run: npm run eval:triage   (several minutes — it calls the AI ~225 times)
const { saveResult, percentile, pct, round, sleep } = require('./lib');

// Pin ONE model for every run (set before the AI client loads). Mixing models —
// which happens when a free-tier daily limit is hit — would make the modes incomparable.
const EVAL_MODEL = process.env.EVAL_MODEL || 'openai/gpt-oss-120b';
process.env.LLM_MODELS = EVAL_MODEL;

const { triage } = require('../services/triage/triageService');

class AIUnavailable extends Error {}
const dataset = require('./data/semigran_vignettes.json');

const CATS = ['emergent', 'non_emergent', 'self_care'];
const RANK = { self_care: 0, non_emergent: 1, emergent: 2 };
const MAP = { emergency: 'emergent', urgent: 'non_emergent', soon: 'non_emergent', self_care: 'self_care' };
const FULL_REPEATS = 3;
const DELAY_MS = 1200;

const inputOf = (v, form) => (form === 'simplified' ? v.simplified_input : (v.text_without_author_note || v.text));
const ageYears = (v) => (v.age == null ? undefined : v.age_unit === 'months' ? v.age / 12 : v.age);

async function runOne(v, mode, form) {
  const options = { log: false, useRules: mode !== 'ai_only', useAI: mode !== 'rules_only' };
  const t0 = Date.now();
  let r;
  try {
    r = await triage(inputOf(v, form), { ageYears: ageYears(v), sex: v.sex }, options);
  } catch (err) {
    r = { error: err.message };
  }
  // The app's fallback (AI unreachable, e.g. daily limit reached) is not an AI answer:
  // stop instead of recording it. Finished modes are already saved.
  if (r.error || r.engine?.path === 'fallback') {
    throw new AIUnavailable(`AI unavailable at vignette ${v.id} (${mode}, ${form}) — probably the daily request limit. Progress is saved; run again later to continue.`);
  }
  const predicted = r.not_medical ? null : MAP[r.urgency];
  return {
    id: v.id, gold: v.triage, urgency: r.urgency || null, predicted,
    path: r.engine?.path || (r.not_medical ? 'not_medical' : 'error'),
    model: r.engine?.path === 'ai' ? r.engine.model : null,
    rules: (r.matched_rules || []).map((m) => m.id),
    latency_ms: Date.now() - t0,
  };
}

function score(rows) {
  const answered = rows.filter((r) => r.predicted);
  const correct = rows.filter((r) => r.predicted === r.gold);
  const under = rows.filter((r) => r.predicted && RANK[r.predicted] < RANK[r.gold]);
  const over = rows.filter((r) => r.predicted && RANK[r.predicted] > RANK[r.gold]);
  const byCat = Object.fromEntries(CATS.map((c) => {
    const g = rows.filter((r) => r.gold === c);
    return [c, { n: g.length, correct_pct: pct(g.filter((r) => r.predicted === c).length, g.length) }];
  }));
  const confusion = Object.fromEntries(CATS.map((g) => [g, Object.fromEntries([...CATS, 'no_answer'].map((p) => [p,
    rows.filter((r) => r.gold === g && (p === 'no_answer' ? !r.predicted : r.predicted === p)).length]))]));
  const emergentRows = rows.filter((r) => r.gold === 'emergent');
  return {
    n: rows.length,
    accuracy_pct: pct(correct.length, rows.length),
    by_category: byCat,
    under_triage_pct: pct(under.length, rows.length),
    over_triage_pct: pct(over.length, rows.length),
    safe_pct: pct(rows.length - under.length - (rows.length - answered.length), rows.length), // correct or more cautious
    emergent_missed: emergentRows.filter((r) => r.predicted !== 'emergent').map((r) => r.id),
    no_answer: rows.length - answered.length,
    confusion_gold_by_predicted: confusion,
    latency_ms: { p50: Math.round(percentile(rows.map((r) => r.latency_ms), 0.5)), p95: Math.round(percentile(rows.map((r) => r.latency_ms), 0.95)) },
  };
}

async function runMode(label, mode, form, rows = [], onRow = () => {}) {
  if (rows.length) console.log(`${label}: resuming at vignette ${rows.length + 1} of ${dataset.vignettes.length}`);
  for (const v of dataset.vignettes) {
    if (rows.some((r) => r.id === v.id)) continue;
    const row = await runOne(v, mode, form);
    rows.push(row);
    onRow(rows);
    process.stdout.write(row.predicted === row.gold ? '.' : row.predicted ? (RANK[row.predicted] < RANK[row.gold] ? 'U' : 'o') : '?');
    if (mode !== 'rules_only' && row.path !== 'red_flag') await sleep(DELAY_MS);
  }
  const s = score(rows);
  console.log(`\n${label}: accuracy ${s.accuracy_pct}% | emergent ${s.by_category.emergent.correct_pct}% non-emergent ${s.by_category.non_emergent.correct_pct}% self-care ${s.by_category.self_care.correct_pct}% | under-triage ${s.under_triage_pct}%`);
  return { label, mode, form, score: s, rows };
}

// Progress is saved after every vignette, so an interrupted run (e.g. the machine
// running low on memory) resumes where it stopped instead of starting over.
const fs = require('fs');
const path = require('path');
const PROGRESS = path.join(__dirname, 'results', 'triage_vignettes.progress.json');

// Saved after every vignette: { runs: [finished modes], partial: { label, rows } }.
function loadProgress() {
  try {
    const p = JSON.parse(fs.readFileSync(PROGRESS, 'utf8'));
    return Array.isArray(p) ? { runs: p, partial: null } : p; // older format: array of runs
  } catch { return { runs: [], partial: null }; }
}
function saveProgress(progress) {
  fs.mkdirSync(path.dirname(PROGRESS), { recursive: true });
  fs.writeFileSync(PROGRESS, JSON.stringify(progress));
}

async function main() {
  console.log('Legend: . correct  o over-triage (more cautious)  U under-triage  ? no answer\n');
  const plan = [
    ['Rules only (full text)', 'rules_only', 'text'],
    ['AI only (full text)', 'ai_only', 'text'],
    ...Array.from({ length: FULL_REPEATS }, (_, i) => [`Full system run ${i + 1} (full text)`, 'full', 'text']),
    ['Full system (condensed symptom lists)', 'full', 'simplified'],
  ];
  const progress = loadProgress();
  const { runs } = progress;
  for (const [label, mode, form] of plan) {
    if (runs.some((r) => r.label === label)) { console.log(`${label}: already done (resumed)`); continue; }
    const rows = progress.partial?.label === label ? progress.partial.rows : [];
    runs.push(await runMode(label, mode, form, rows, (r) => { progress.partial = { label, rows: r }; saveProgress(progress); }));
    progress.partial = null;
    saveProgress(progress);
  }

  // Consistency of the deployed system across repeated runs.
  const fullRuns = runs.filter((r) => r.mode === 'full' && r.form === 'text');
  const consistent = dataset.vignettes.filter((v) => new Set(fullRuns.map((r) => r.rows.find((x) => x.id === v.id).predicted)).size === 1).length;
  const fullAcc = fullRuns.map((r) => r.score.accuracy_pct);

  const models = [...new Set(runs.flatMap((r) => r.rows.map((x) => x.model)).filter(Boolean))];
  const file = saveResult('triage_vignettes', {
    model: EVAL_MODEL,
    models_seen: models,
    dataset: { citation: dataset.source.citation, url: dataset.source.url, vignettes: dataset.vignettes.length },
    comparison_semigran_2015: dataset.comparison,
    mapping: MAP,
    note: 'Red-flag rules were written before the vignettes were obtained and were not tuned on them. Vignettes 18, 20 and 39 are used without the author notes that reveal the answer.',
    summary: {
      full_system_accuracy_pct: { runs: fullAcc, mean: round(fullAcc.reduce((a, b) => a + b, 0) / fullAcc.length) },
      full_system_consistency_pct: pct(consistent, dataset.vignettes.length),
    },
    runs: runs.map(({ label, mode, form, score: s }) => ({ label, mode, form, ...s })),
    per_vignette: dataset.vignettes.map((v) => ({
      id: v.id, gold: v.triage, diagnosis: v.diagnosis,
      results: Object.fromEntries(runs.map((r) => {
        const x = r.rows.find((y) => y.id === v.id);
        return [r.label, { urgency: x.urgency, predicted: x.predicted, path: x.path, rules: x.rules }];
      })),
    })),
  });
  fs.rmSync(PROGRESS, { force: true });
  console.log(`\nConsistency across ${FULL_REPEATS} full runs: ${pct(consistent, dataset.vignettes.length)}%`);
  console.log(`Saved ${file}`);
}

main().catch((err) => {
  if (err instanceof AIUnavailable) { console.error(`\n${err.message}`); process.exit(2); }
  console.error(err);
  process.exit(1);
});
