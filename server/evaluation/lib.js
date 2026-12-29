// Shared helpers for the evaluation scripts (Phase 5).
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const RESULTS_DIR = path.join(__dirname, 'results');
const DATA_DIR = path.join(__dirname, 'data');

function saveResult(name, data) {
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const file = path.join(RESULTS_DIR, `${name}.json`);
  fs.writeFileSync(file, JSON.stringify({ generated_at: new Date().toISOString(), ...data }, null, 1));
  return file;
}

function loadResult(name) {
  const file = path.join(RESULTS_DIR, `${name}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
}

function percentile(values, p) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const idx = (v.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return v[lo] + (v[hi] - v[lo]) * (idx - lo);
}

const pct = (n, d) => (d ? Math.round((1000 * n) / d) / 10 : null);
const round = (x, d = 1) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = { RESULTS_DIR, DATA_DIR, saveResult, loadResult, percentile, pct, round, sleep };
