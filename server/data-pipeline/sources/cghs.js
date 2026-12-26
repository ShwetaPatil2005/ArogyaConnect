// CGHS (Central Government Health Scheme) empanelled facilities in Pune.
// Best available source of SPECIALTIES per hospital, plus the national HFR id.
const { cghs } = require('../config');
const { request, saveRaw, loadRaw } = require('../lib/http');
const { clean, extractPincode, inPuneDistrict } = require('../lib/text');
const { fromCghs, CGHS_NON_HOSPITAL } = require('../lib/capabilities');

const RAW_FILE = 'cghs_pune_empanelled.json';
const LIST_URL = `${cghs.base}/getEmpanelledHospitalsLgnFtr?stateCode=${cghs.stateCode}&cityCode=${cghs.cityCode}&status=1&tier=&category=0`;

async function fetchSource() {
  const res = await request(LIST_URL, { headers: { Accept: 'application/json' } });
  const data = await res.json();
  if (!Array.isArray(data.hospitalList)) throw new Error('Unexpected CGHS response: ' + JSON.stringify(data).slice(0, 200));
  saveRaw(RAW_FILE, data);
  return data.hospitalList.length;
}

function parse() {
  const data = loadRaw(RAW_FILE);
  if (!data) return [];
  const out = [];
  for (const h of data.hospitalList) {
    const specialities = String(h.specialities || '').split(',').map((s) => s.trim()).filter(Boolean);
    // Skip labs, dental and wellness centres - not hospitals a patient should be routed to.
    const isHospital = specialities.some((s) => !CGHS_NON_HOSPITAL.has(s));
    if (!isHospital) continue;

    const m = String(h.mapLink || '').match(/q=(-?[\d.]+),\s*(-?[\d.]+)/);
    let lat = m ? Number(m[1]) : null;
    let lon = m ? Number(m[2]) : null;
    if (lat != null && !inPuneDistrict(lat, lon)) { lat = null; lon = null; }

    const address = clean(h.address);
    out.push({
      source: 'cghs',
      source_record_id: h.hfrId || clean(h.hospitalName),
      source_url: LIST_URL,
      mode: 'create',                 // may add hospitals missing from OSM
      name: clean(h.hospitalName),
      address,
      pincode: extractPincode(address),
      lat,
      lon,
      phone: clean(h.contactNo),
      hfr_id: clean(h.hfrId),
      capabilities: fromCghs(specialities),
      schemes: [{
        scheme: 'CGHS',
        valid_until: h.validityEnd ? h.validityEnd.slice(0, 10) : null,
        details: { tier: h.tier, status: h.statusName, valid_from: h.validityStart?.slice(0, 10), specialities },
      }],
      raw: h,
    });
  }
  return out;
}

module.exports = { name: 'cghs', fetchSource, parse };
