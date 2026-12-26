// NABH accreditation status. Enrich-only: matched to hospitals by name +
// pincode. NABH's own map coordinates are unreliable and are NOT used.
const { nabh } = require('../config');
const { request, saveRaw, loadRaw, sleep } = require('../lib/http');
const { clean, extractPincode } = require('../lib/text');

const RAW_FILE = 'nabh_pune_pages.json';

async function fetchPage(page) {
  const body = new URLSearchParams({ action: 'get_hospitals', q: nabh.query, page: String(page) });
  const res = await request(nabh.endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', Accept: 'application/json' },
    body: body.toString(),
  });
  return res.json();
}

async function fetchSource() {
  const first = await fetchPage(1);
  const pages = [first.html];
  const total = first.pagination?.total_pages || 1;
  for (let p = 2; p <= total; p++) {
    await sleep(nabh.delayMs);
    pages.push((await fetchPage(p)).html);
  }
  saveRaw(RAW_FILE, { fetched_at: new Date().toISOString(), total_results: first.pagination?.total_results, pages });
  return first.pagination?.total_results;
}

const strip = (s) => String(s).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();

// Programme from the accreditation number prefix.
function programme(accNo) {
  const a = (accNo || '').toUpperCase();
  if (a.startsWith('PESHCO')) return 'entry_level_small_hco';
  if (a.startsWith('PEH')) return 'entry_level_hospital';
  if (a.startsWith('SHCO')) return 'small_hco';
  if (a.startsWith('H-') || a.startsWith('H/') || /^H\d/.test(a)) return 'hospital';
  if (a.startsWith('EYE')) return 'eye';
  if (a.startsWith('MIS')) return 'imaging';
  if (/^\d{4}-/.test(a)) return 'empanelment';
  return 'other';
}

function parse() {
  const data = loadRaw(RAW_FILE);
  if (!data) return [];
  const out = [];
  for (const html of data.pages) {
    for (const card of html.split('organisation-list').slice(1)) {
      // Each piece starts with the rest of its opening tag (e.g. `1">`), so a
      // leading "<" turns that into a whole tag for strip() to remove; any
      // unclosed tag at the very end (start of the next card) is dropped.
      const cols = card.split(/class="hs-col hs-col-/).slice(1)
        .map((c) => strip('<' + c.replace(/<[^>]*$/, '')));
      if (cols.length < 5) continue;
      const [rawName, address, , accNo, status] = cols;
      // Some names include the address after the first comma.
      const name = clean(rawName.split(',')[0]);
      const prog = programme(accNo);
      if (['imaging', 'other'].includes(prog)) continue;
      out.push({
        source: 'nabh',
        source_record_id: clean(accNo) || name,
        source_url: 'https://nabh.co/find-a-healthcare-organisation/',
        mode: 'enrich',
        name,
        address: clean(address),
        pincode: extractPincode(address),
        lat: null,
        lon: null,
        capabilities: [],
        schemes: [],
        nabh: {
          status: clean(status),
          accreditation_no: clean(accNo),
          programme: prog,
          // "Accredited on 6th Edition" and "Renewed on 5th Edition" are both current
          // full accreditation; "Withdrawal of Accreditation" is not.
          accredited: /accredited on|renewed on/i.test(status || '') && !/withdraw/i.test(status || '') &&
            ['hospital', 'small_hco', 'eye'].includes(prog),
        },
        raw: { name: rawName, address, accNo, status },
      });
    }
  }
  return out;
}

module.exports = { name: 'nabh', fetchSource, parse };
