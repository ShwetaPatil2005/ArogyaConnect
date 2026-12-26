const fs = require('fs');
const path = require('path');
const { RAW_DIR, USER_AGENT } = require('../config');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function request(url, { method = 'GET', headers = {}, body, retries = 3, timeoutMs = 90000 } = {}) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        method,
        body,
        headers: { 'User-Agent': USER_AGENT, ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) await sleep(2000 * attempt);
    }
  }
  throw lastErr;
}

function rawPath(file) {
  return path.join(RAW_DIR, file);
}

function saveRaw(file, data) {
  fs.mkdirSync(RAW_DIR, { recursive: true });
  fs.writeFileSync(rawPath(file), typeof data === 'string' ? data : JSON.stringify(data, null, 1));
}

function loadRaw(file) {
  const p = rawPath(file);
  if (!fs.existsSync(p)) return null;
  const text = fs.readFileSync(p, 'utf8');
  return file.endsWith('.json') ? JSON.parse(text) : text;
}

module.exports = { request, saveRaw, loadRaw, sleep };
