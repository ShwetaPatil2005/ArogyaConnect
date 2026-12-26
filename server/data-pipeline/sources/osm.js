// OpenStreetMap (Overpass API) - the base list of hospitals in Pune District.
// Licence: ODbL. Credit "(c) OpenStreetMap contributors".
const { osm } = require('../config');
const { request, saveRaw, loadRaw } = require('../lib/http');
const { clean, extractPincode } = require('../lib/text');
const { fromText } = require('../lib/capabilities');

const RAW_FILE = 'osm_pune_hospitals.json';

async function fetchSource() {
  const query = `[out:json][timeout:120];
area(${osm.areaId})->.pune;
(
  nwr["amenity"="hospital"](area.pune);
  nwr["healthcare"="hospital"](area.pune);
);
out center tags;`;
  const res = await request(osm.endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: 'data=' + encodeURIComponent(query),
  });
  const data = await res.json();
  saveRaw(RAW_FILE, data);
  return data.elements.length;
}

function ownershipFrom(tag) {
  if (!tag) return null;
  const t = tag.toLowerCase();
  if (t === 'private' || t === 'business') return 'private';
  if (t === 'public' || t === 'government') return 'government';
  if (t === 'charitable' || t === 'religious' || t === 'ngo') return 'trust';
  return null;
}

function parse() {
  const data = loadRaw(RAW_FILE);
  if (!data) return [];
  const out = [];
  for (const el of data.elements) {
    const t = el.tags || {};
    const name = clean(t.name || t['name:en']);
    // Unnamed or generically named ("Hospital", "Clinic") entries can't be shown to patients.
    if (!name || /^(hospital|clinic|dispensary|हॉस्पिटल|रुग्णालय)$/i.test(name)) continue;
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;

    const address = clean(t['addr:full']) ||
      clean([t['addr:housenumber'], t['addr:street'], t['addr:suburb'], t['addr:city']].filter(Boolean).join(', '));

    const caps = fromText(t['healthcare:speciality']).map((c) => [c, 'inferred']);
    if (t.emergency === 'yes') caps.push(['emergency_24x7', 'inferred']);

    out.push({
      source: 'osm',
      source_record_id: `${el.type}/${el.id}`,
      source_url: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      mode: 'base',
      name,
      address,
      pincode: clean(t['addr:postcode']) || extractPincode(address),
      lat,
      lon,
      phone: clean(t.phone || t['contact:phone']),
      website: clean(t.website || t['contact:website']),
      ownership: ownershipFrom(t['operator:type']),
      emergency: t.emergency === 'yes' ? true : t.emergency === 'no' ? false : null,
      beds: Number.parseInt(t.beds, 10) || null,
      capabilities: caps,
      schemes: [],
      raw: el,
    });
  }
  return out;
}

module.exports = { name: 'osm', fetchSource, parse };
