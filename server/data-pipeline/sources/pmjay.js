// PM-JAY (Ayushman Bharat) empanelled hospital NAMES for Pune.
// Only the public name-list endpoint is used (the detailed search sits behind a
// captcha, which we deliberately do not bypass). Enrich-only, name matching.
const { pmjay } = require('../config');
const { request, saveRaw, loadRaw } = require('../lib/http');
const { clean } = require('../lib/text');

const RAW_FILE = 'pmjay_pune_names.json';

// Response format: [d1~v1, d2~v2, ...] where each display d equals its value v.
// Names may themselves contain ", ", so split on "~" and peel off the known
// previous value instead of splitting on commas.
function parseNameList(text) {
  const parts = text.trim().replace(/^\[|\]$/g, '').split('~');
  if (parts.length < 2) return [];
  const names = [parts[0].trim()];
  for (let i = 1; i < parts.length - 1; i++) {
    const prev = names[names.length - 1];
    const seg = parts[i];
    names.push((seg.startsWith(prev + ', ') ? seg.slice(prev.length + 2) : seg.split(/, (?=[^,]*$)/).pop()).trim());
  }
  return names.filter(Boolean);
}

async function fetchSource() {
  const url = `${pmjay.endpoint}?actionVal=GETHOSPNAMESLIST&stateId=${pmjay.stateId}&distCode=${pmjay.distCode}` +
    '&hospType=-1&hospSpec=-1&empanelmentType=-1&hospName=-1&specSearch=N';
  const res = await request(url, { method: 'POST', headers: { 'X-Requested-With': 'XMLHttpRequest' } });
  const all = parseNameList(await res.text());
  if (!all.length) throw new Error('PM-JAY returned no names');
  saveRaw(RAW_FILE, { fetched_at: new Date().toISOString(), all });
  return all.length;
}

function parse() {
  const data = loadRaw(RAW_FILE);
  if (!data) return [];
  return [...new Set(data.all)].map((display) => {
    // Some entries carry ",Pvt,Khed,Pune" style suffixes.
    const parts = display.split(',').map((s) => s.trim());
    const name = clean(parts[0]);
    const flags = parts.slice(1).join(' ').toLowerCase();
    return {
      source: 'pmjay',
      source_record_id: display,
      source_url: 'https://hospitals.pmjay.gov.in/Search/empnlWorkFlow.htm?actionFlag=ViewRegisteredHosptlsNew',
      mode: 'enrich',
      name,
      lat: null,
      lon: null,
      ownership: /\bgovt\b/.test(flags) ? 'government' : /\bpvt\b/.test(flags) ? 'private' : null,
      capabilities: [],
      schemes: [{ scheme: 'PMJAY', details: null, valid_until: null }],
      raw: { display },
    };
  }).filter((r) => r.name);
}

module.exports = { name: 'pmjay', fetchSource, parse };
