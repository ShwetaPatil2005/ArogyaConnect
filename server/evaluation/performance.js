// Response times as the user experiences them (over HTTP; backend must be running).
//   * hospital search, ranked for an emergency condition
//   * hospital search without a condition (distance only)
//   * triage when a red-flag rule fires (no AI call)
// Triage times with the AI are taken from the vignette evaluation.
//
// Run: npm run eval:performance
const { saveResult, percentile, round } = require('./lib');
const { createClient } = require('@supabase/supabase-js');

const PROBE_TEXT = 'Crushing chest pain spreading to my left arm and sweating [performance test]';

const API = 'http://127.0.0.1:3001/api';
const N = 30;

// A few points across Pune, cycled through.
const POINTS = [[18.5089, 73.926], [18.5072, 73.8057], [18.5913, 73.7389], [18.5204, 73.8567], [18.6298, 73.7997], [18.4575, 73.8508]];

async function time(fn) {
  const t0 = performance.now();
  await fn();
  return performance.now() - t0;
}

async function measure(label, makeRequest) {
  await makeRequest(0); // warm-up (first call loads the hospital cache)
  const ms = [];
  for (let i = 0; i < N; i++) ms.push(await time(() => makeRequest(i)));
  const s = { requests: N, p50_ms: round(percentile(ms, 0.5)), p95_ms: round(percentile(ms, 0.95)), max_ms: round(Math.max(...ms)) };
  console.log(`${label}: p50 ${s.p50_ms} ms, p95 ${s.p95_ms} ms`);
  return [label, s];
}

async function main() {
  const startedAt = new Date().toISOString();
  const get = (path) => fetch(API + path).then((r) => { if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`); return r.json(); });
  const results = Object.fromEntries([
    await measure('search_ranked_heart_attack', (i) => { const [lat, lng] = POINTS[i % POINTS.length]; return get(`/hospitals/search?condition=heart_attack&lat=${lat}&lng=${lng}&limit=40`); }),
    await measure('search_distance_only', (i) => { const [lat, lng] = POINTS[i % POINTS.length]; return get(`/hospitals/search?lat=${lat}&lng=${lng}&limit=40`); }),
    await measure('hospital_detail', () => get('/hospitals/471')),
    // Red-flag path, no AI. These requests write rows to triage_logs; they are deleted below.
    await measure('triage_red_flag', () => fetch(`${API}/triage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symptoms: PROBE_TEXT }),
    }).then((r) => r.json())),
  ]);
  // Remove the test rows so evaluation runs do not count as real usage.
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { count } = await supabase.from('triage_logs').delete({ count: 'exact' }).eq('symptoms_text', PROBE_TEXT).gte('created_at', startedAt);
  console.log(`Removed ${count} test rows from triage_logs`);

  const file = saveResult('performance', { note: 'Measured over HTTP on the development machine (local backend, remote Supabase).', results });
  console.log(`Saved ${file}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
