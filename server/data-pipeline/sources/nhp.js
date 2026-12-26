// National Hospital Directory (data.gov.in). Licence: Government Open Data License - India.
// The dataset is old (one-time release), so it only ENRICHES hospitals found
// elsewhere - it never adds new ones (they may have closed since).
const { nhp } = require('../config');
const { request, saveRaw, loadRaw } = require('../lib/http');
const { clean, inPuneDistrict } = require('../lib/text');
const { fromText } = require('../lib/capabilities');

const RAW_FILE = 'nhp_pune_hospitals.json';

// Minimal RFC 4180 CSV parser (handles quotes, commas and newlines in fields).
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

async function fetchSource() {
  const res = await request(nhp.csvUrl, { timeoutMs: 180000 });
  const rows = parseCsv(await res.text());
  const header = rows[0];
  const pune = rows.slice(1)
    .map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])))
    .filter((r) => (r.District || '').trim().toLowerCase() === nhp.district.toLowerCase());
  saveRaw(RAW_FILE, pune);   // keep only the Pune rows (the full file is 10 MB)
  return pune.length;
}

function parse() {
  const rows = loadRaw(RAW_FILE);
  if (!rows) return [];
  return rows.map((r) => {
    const [lat, lon] = String(r.Location_Coordinates || '').split(',').map((v) => Number(v.trim()));
    const okCoords = Number.isFinite(lat) && Number.isFinite(lon) && inPuneDistrict(lat, lon);
    const category = (clean(r.Hospital_Category) || '').toLowerCase();
    const caps = fromText([clean(r.Specialties), clean(r.Facilities)].filter(Boolean).join(','));
    return {
      source: 'nhp',
      source_record_id: clean(r.Sr_No) || clean(r.Hospital_Name),
      source_url: 'https://www.data.gov.in/resource/national-hospital-directory-geo-code-and-additional-parameters-updated-till-last-month',
      mode: 'enrich',
      name: clean(r.Hospital_Name),
      address: clean(r.Address_Original_First_Line),
      pincode: clean(r.Pincode),
      lat: okCoords ? lat : null,
      lon: okCoords ? lon : null,
      phone: clean(r.Mobile_Number) || clean(r.Telephone) || clean(r.Hospital_Fax),
      website: clean(r.Website),
      ownership: category.includes('public') || category.includes('gov') ? 'government'
        : category.includes('private') ? 'private' : null,
      capabilities: caps.map((c) => [c, 'listed']),
      schemes: [],
      raw: r,
    };
  }).filter((r) => r.name);
}

module.exports = { name: 'nhp', fetchSource, parse };
