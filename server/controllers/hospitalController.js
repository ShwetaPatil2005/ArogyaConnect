// Hospital search, comparison and detail — all from the Pune hospital database
// (see server/data-pipeline). Nothing here is generated or estimated: if a fact
// is not in a public source, it is shown as "not listed".
const { rankHospitals, getHospital, getMeta, PUNE_CENTRE } = require('../services/hospitals/rankingService');

const num = (v) => (v === undefined || v === null || v === '' ? NaN : Number(v));

function searchParams(query) {
  return {
    lat: num(query.lat),
    lng: num(query.lng),
    label: typeof query.label === 'string' ? query.label.slice(0, 80) : undefined,
    condition: query.condition || undefined,
    specialty: query.specialty || undefined,
    q: typeof query.q === 'string' ? query.q.slice(0, 100) : undefined,
    scheme: ['PMJAY', 'CGHS'].includes(query.scheme) ? query.scheme : undefined,
    nabh: query.nabh === 'true' || query.nabh === '1',
    limit: query.limit,
  };
}

// GET /api/hospitals/search?lat&lng&condition&specialty&q&scheme&nabh&limit
const searchHospitals = async (req, res) => {
  try {
    return res.status(200).json(await rankHospitals(searchParams(req.query)));
  } catch (err) {
    console.error('Hospital search error:', err);
    return res.status(500).json({ error: 'Could not load hospitals.' });
  }
};

// GET /api/hospitals/compare?ids=1,2,3&condition&specialty&lat&lng
const compareHospitals = async (req, res) => {
  try {
    const ids = String(req.query.ids || '').split(',').map(Number).filter(Number.isInteger).slice(0, 4);
    if (!ids.length) return res.status(400).json({ error: 'Choose at least one hospital to compare.' });
    return res.status(200).json(await rankHospitals({ ...searchParams(req.query), ids, q: undefined, scheme: undefined, nabh: false }));
  } catch (err) {
    console.error('Hospital compare error:', err);
    return res.status(500).json({ error: 'Could not compare hospitals.' });
  }
};

// GET /api/hospitals/meta  -> conditions and specialties for filters
const getHospitalMeta = async (req, res) => {
  try {
    return res.status(200).json(await getMeta());
  } catch (err) {
    console.error('Hospital meta error:', err);
    return res.status(500).json({ error: 'Could not load filters.' });
  }
};

// GET /api/hospitals/geocode?q=Kothrud  -> a point inside Pune District
const geocodeArea = async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (!q) return res.status(400).json({ error: 'Type an area, e.g. Kothrud.' });
  try {
    // Bias the search to the Pune District bounding box.
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&bounded=1&viewbox=73.3,19.5,75.2,17.8&q=${encodeURIComponent(q)}`;
    const r = await fetch(url, {
      headers: { 'User-Agent': 'ArogyaConnect/1.0 (student project)', 'Accept-Language': 'en' },
      signal: AbortSignal.timeout(6000),
    });
    const data = r.ok ? await r.json() : [];
    if (!data.length) return res.status(404).json({ error: `Could not find "${q}" in Pune District.` });
    return res.status(200).json({ lat: Number(data[0].lat), lng: Number(data[0].lon), label: data[0].display_name.split(',').slice(0, 2).join(',') });
  } catch (err) {
    console.error('Geocode error:', err.message);
    return res.status(502).json({ error: 'Location search is unavailable right now.' });
  }
};

// GET /api/hospitals/:id
const getHospitalById = async (req, res) => {
  try {
    const h = await getHospital(Number(req.params.id));
    if (!h) return res.status(404).json({ error: 'Hospital not found.' });
    return res.status(200).json(h);
  } catch (err) {
    console.error('Hospital detail error:', err);
    return res.status(500).json({ error: 'Could not load hospital.' });
  }
};

// GET /api/hospitals/nearby  (older clients) -> plain list sorted by the same engine
const getNearbyHospitals = async (req, res) => {
  try {
    const result = await rankHospitals({ ...searchParams(req.query), limit: req.query.limit || 20 });
    return res.status(200).json(result.hospitals);
  } catch (err) {
    console.error('Nearby hospitals error:', err);
    return res.status(500).json({ error: 'Could not load hospitals.' });
  }
};

module.exports = {
  searchHospitals,
  compareHospitals,
  getHospitalMeta,
  geocodeArea,
  getHospitalById,
  getNearbyHospitals,
  PUNE_CENTRE,
};
