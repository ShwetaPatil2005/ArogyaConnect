import { useState, useEffect, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Search, MapPin, Navigation, Calendar, Phone, Activity, Scale, X, ChevronRight,
  Info, AlertTriangle, ExternalLink, Siren, Database,
} from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { CapabilityChip, HospitalBadges, StatusLegend } from '../components/HospitalBits';
import { API, directionsUrl, formatKm } from '../lib/hospitalUtils';
import BookingModal from '../components/BookingModal';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({ iconUrl: markerIcon, iconRetinaUrl: markerIcon2x, shadowUrl: markerShadow });

const PUNE = [18.5204, 73.8567];

function MapUpdater({ center, zoom = 13 }) {
  const map = useMap();
  useEffect(() => {
    if (center && !isNaN(center[0]) && !isNaN(center[1])) map.flyTo(center, zoom, { duration: 1.2 });
  }, [center, map, zoom]);
  return null;
}

const SkeletonCard = () => (
  <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 animate-pulse flex flex-col gap-3">
    <div className="h-5 bg-slate-200 rounded w-3/4" />
    <div className="h-4 bg-slate-200 rounded w-1/2" />
    <div className="flex gap-2"><div className="h-5 bg-slate-200 rounded w-16" /><div className="h-5 bg-slate-200 rounded w-20" /></div>
    <div className="h-9 bg-slate-200 rounded-lg w-full mt-2" />
  </div>
);

export default function Hospitals() {
  const navigate = useNavigate();
  const location = useLocation();
  const params = new URLSearchParams(location.search);

  // Filters (initialised from the URL, e.g. links from the Symptom Checker)
  const [condition, setCondition] = useState(params.get('condition') || '');
  const [specialty, setSpecialty] = useState(params.get('specialty') || '');
  const [scheme, setScheme] = useState(params.get('scheme') || '');
  const [nabhOnly, setNabhOnly] = useState(params.get('nabh') === 'true');
  const [nameQuery, setNameQuery] = useState('');
  const [submittedName, setSubmittedName] = useState('');

  // Location: URL point > fresh GPS > central Pune. Never a remembered city.
  const urlLat = parseFloat(params.get('lat'));
  const urlLng = parseFloat(params.get('lng'));
  const hasUrlPoint = !isNaN(urlLat) && !isNaN(urlLng);
  const canGeolocate = typeof navigator !== 'undefined' && 'geolocation' in navigator;
  const [origin, setOrigin] = useState(hasUrlPoint ? { lat: urlLat, lng: urlLng, label: 'Your location' } : null);
  const [areaInput, setAreaInput] = useState('');
  const [locating, setLocating] = useState(!hasUrlPoint && canGeolocate);
  const [locationNote, setLocationNote] = useState('');

  const [meta, setMeta] = useState({ conditions: [], specialties: [] });
  const [response, setResponse] = useState(null); // { key, data } or { key, error }
  const [activeId, setActiveId] = useState(null);
  const [mapCenter, setMapCenter] = useState(PUNE);
  const [compareIds, setCompareIds] = useState([]);
  const [bookingHospital, setBookingHospital] = useState(null);
  const markerRefs = useRef({});

  // Old versions of the page remembered a city forever (e.g. "Nagpur"). Clear it.
  useEffect(() => {
    try { localStorage.removeItem('arogya_user_city'); localStorage.removeItem('arogya_user_coords'); } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    fetch(`${API}/hospitals/meta`).then((r) => r.json()).then(setMeta).catch(() => {});
  }, []);

  // Asks the browser for the current position; state is only set in the callbacks.
  const requestPosition = useCallback(() => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'Your location' });
        setLocationNote('');
        setLocating(false);
      },
      () => {
        setLocationNote('Location permission was not given. Showing central Pune — type your area for better results.');
        setOrigin(null);
        setLocating(false);
      },
      { timeout: 8000, maximumAge: 60000 }
    );
  }, []);

  const locateMe = () => {
    if (!canGeolocate) { setLocationNote('Your browser cannot share location. Type your area instead.'); return; }
    setLocating(true);
    requestPosition();
  };

  // Ask for a fresh location once, unless the URL already gave one.
  useEffect(() => {
    if (!hasUrlPoint && canGeolocate) requestPosition();
  }, [hasUrlPoint, canGeolocate, requestPosition]);

  const searchArea = async (e) => {
    e?.preventDefault();
    if (!areaInput.trim()) return;
    setLocating(true);
    try {
      const r = await fetch(`${API}/hospitals/geocode?q=${encodeURIComponent(areaInput)}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      setOrigin({ lat: data.lat, lng: data.lng, label: data.label });
      setLocationNote('');
    } catch (err) {
      setLocationNote(err.message || 'Could not find that area.');
    } finally {
      setLocating(false);
    }
  };

  // The search request for the current filters + location. "Loading" simply means
  // the latest response is for a different request.
  const preselectName = params.get('hospital') || '';
  const requestKey = (() => {
    const q = new URLSearchParams();
    if (origin) { q.set('lat', origin.lat); q.set('lng', origin.lng); q.set('label', origin.label); }
    if (condition) q.set('condition', condition);
    if (specialty) q.set('specialty', specialty);
    if (scheme) q.set('scheme', scheme);
    if (nabhOnly) q.set('nabh', 'true');
    if (submittedName) q.set('q', submittedName);
    q.set('limit', '40');
    return q.toString();
  })();

  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/hospitals/search?${requestKey}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Could not load hospitals'))))
      .then((data) => {
        if (cancelled) return;
        setResponse({ key: requestKey, data });
        setMapCenter([data.origin.lat, data.origin.lng]);
        if (preselectName) {
          const match = data.hospitals.find((h) => h.name.toLowerCase() === preselectName.toLowerCase());
          if (match) { setActiveId(match.id); setMapCenter([match.lat, match.lng]); }
        }
      })
      .catch((err) => {
        // Keep showing the previous results alongside the error.
        if (!cancelled) setResponse((prev) => ({ data: prev?.data, key: requestKey, error: err.message === 'Failed to fetch' ? 'Server is not running. Please start the backend.' : err.message }));
      });
    return () => { cancelled = true; };
  }, [requestKey, preselectName]);

  const isLoading = response?.key !== requestKey;
  const error = !isLoading ? response?.error || '' : '';
  const result = response?.data || null;

  const toggleCompare = (e, id) => {
    e.stopPropagation();
    setCompareIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : ids.length >= 4 ? ids : [...ids, id]));
  };

  const openBooking = (e, hospital) => {
    e.stopPropagation();
    if (!localStorage.getItem('arogya_auth_token')) { navigate('/login'); return; }
    setBookingHospital(hospital);
  };

  const focusHospital = (h) => {
    setActiveId(h.id);
    setMapCenter([h.lat, h.lng]);
    setTimeout(() => markerRefs.current[h.id]?.openPopup(), 300);
  };

  const goCompare = () => {
    const q = new URLSearchParams({ ids: compareIds.join(',') });
    if (condition) q.set('condition', condition);
    if (specialty) q.set('specialty', specialty);
    if (origin) { q.set('lat', origin.lat); q.set('lng', origin.lng); }
    navigate(`/compare-hospitals?${q}`);
  };

  const hospitals = result?.hospitals || [];
  const ranked = result?.ranking === 'capability';
  const conditionInfo = result?.condition;
  const isEmergency = conditionInfo?.urgency === 'emergency';

  return (
    <div className="bg-slate-50 min-h-screen py-6 px-4 lg:px-8 relative">
      <div className="max-w-[1600px] mx-auto flex flex-col lg:flex-row gap-6">

        {/* Left: filters + list */}
        <div className="w-full lg:w-1/2 xl:w-7/12 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
                <Activity className="w-8 h-8 text-blue-600" /> Pune Hospitals
              </h1>
              <p className="text-slate-500 mt-1 font-medium">
                {meta.hospital_count ? `${meta.hospital_count} hospitals` : 'Hospitals'} from public sources, ranked for what you need.
              </p>
            </div>
            <button onClick={goCompare} disabled={compareIds.length < 2}
              className="px-4 py-2.5 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 text-blue-700 font-bold rounded-xl text-xs flex items-center gap-2 border border-blue-200 shrink-0">
              <Scale className="w-4 h-4" /> Compare ({compareIds.length})
            </button>
          </div>

          {isEmergency && (
            <div className="bg-red-600 text-white rounded-2xl p-4 flex items-center gap-3">
              <Siren className="w-6 h-6 shrink-0" />
              <p className="font-semibold">Emergency? Call <a href="tel:108" className="underline font-extrabold">108</a> or <a href="tel:112" className="underline font-extrabold">112</a> first — the ambulance team can take you to the right hospital.</p>
            </div>
          )}

          {/* Location */}
          <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100 flex flex-col gap-3">
            <form onSubmit={searchArea} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <MapPin className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-red-500" />
                <input type="text" value={areaInput} onChange={(e) => setAreaInput(e.target.value)}
                  placeholder="Type your area, e.g. Kothrud, Hadapsar, Wakad"
                  aria-label="Your area in Pune"
                  className="w-full pl-11 pr-3 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none font-medium" />
              </div>
              <button type="submit" className="px-5 py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl">Set area</button>
              <button type="button" onClick={locateMe}
                className="px-4 py-3 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-xl border border-blue-200 flex items-center justify-center gap-2">
                <Navigation className={`w-4 h-4 ${locating ? 'animate-pulse' : ''}`} /> Use my location
              </button>
            </form>
            <p className="text-sm text-slate-600 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-slate-400" />
              Distances from: <strong>{locating ? 'locating...' : result?.origin?.label || '—'}</strong>
            </p>
            {result?.origin?.outside_coverage && (
              <p className="text-sm text-amber-800 bg-amber-50 border border-amber-100 rounded-lg p-2.5">
                Your detected location seems to be outside Pune District, which ArogyaConnect covers. Showing distances from central Pune — type your area for accurate results.
              </p>
            )}
            {locationNote && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-100 rounded-lg p-2.5">{locationNote}</p>}
          </div>

          {/* Filters */}
          <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="f-condition" className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">I need care for</label>
              <select id="f-condition" value={condition} onChange={(e) => setCondition(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:ring-2 focus:ring-blue-500 outline-none">
                <option value="">Any condition</option>
                {meta.conditions.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="f-specialty" className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">Specialty</label>
              <select id="f-specialty" value={specialty} onChange={(e) => setSpecialty(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:ring-2 focus:ring-blue-500 outline-none">
                <option value="">Any specialty</option>
                {meta.specialties.map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="f-scheme" className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">Government scheme</label>
              <select id="f-scheme" value={scheme} onChange={(e) => setScheme(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:ring-2 focus:ring-blue-500 outline-none">
                <option value="">Any</option>
                <option value="PMJAY">PM-JAY (Ayushman Bharat)</option>
                <option value="CGHS">CGHS</option>
              </select>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); setSubmittedName(nameQuery.trim()); }}>
              <label htmlFor="f-name" className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">Hospital name</label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input id="f-name" value={nameQuery} onChange={(e) => setNameQuery(e.target.value)} placeholder="Search and press Enter"
                  className="w-full pl-9 pr-8 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:ring-2 focus:ring-blue-500 outline-none" />
                {submittedName && (
                  <button type="button" onClick={() => { setNameQuery(''); setSubmittedName(''); }} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400" aria-label="Clear name search"><X className="w-4 h-4" /></button>
                )}
              </div>
            </form>
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 sm:col-span-2 cursor-pointer">
              <input type="checkbox" checked={nabhOnly} onChange={(e) => setNabhOnly(e.target.checked)} className="w-4 h-4 accent-blue-600" />
              NABH-accredited only
            </label>
          </div>

          {/* What the ranking is based on */}
          {ranked && result.requirements && (
            <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4 text-sm text-blue-900">
              <p className="font-bold mb-1.5">
                Ranked for {conditionInfo ? conditionInfo.name.toLowerCase() : result.specialty?.label}: facilities needed first, then distance{isEmergency ? ' (weighted more in emergencies)' : ''}, then NABH.
              </p>
              <p>Needs: {result.requirements.required.map((r) => r.label).join(', ')}
                {result.requirements.preferred.length > 0 && <span className="text-blue-700"> · Helpful: {result.requirements.preferred.map((r) => r.label).join(', ')}</span>}
              </p>
            </div>
          )}

          {result?.insight && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-sm text-amber-900 flex gap-3">
              <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
              <p><strong>Nearest isn't always right.</strong> The closest hospital, {result.insight.nearest.name} ({formatKm(result.insight.nearest.distance_km)}), lists {result.insight.nearest.required_met} of {result.insight.required_total} facilities needed. {result.insight.best.name} ({formatKm(result.insight.best.distance_km)}) lists {result.insight.best.required_met} of {result.insight.required_total}.</p>
            </div>
          )}

          {ranked && <StatusLegend />}

          {/* Results */}
          <div className="flex flex-col gap-3 pb-24 lg:overflow-y-auto lg:pr-1" style={{ maxHeight: 'calc(100vh - 160px)' }}>
            {error && <div className="bg-red-50 text-red-700 border border-red-100 rounded-xl p-4 font-semibold">{error}</div>}
            {isLoading ? (
              <><SkeletonCard /><SkeletonCard /><SkeletonCard /></>
            ) : hospitals.length === 0 ? (
              <div className="py-12 text-center bg-white rounded-2xl border border-dashed border-slate-300">
                <Search className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <h3 className="text-lg font-bold text-slate-700">No hospitals match these filters</h3>
                <p className="text-slate-500">Try removing a filter.</p>
              </div>
            ) : (
              hospitals.map((h, idx) => (
                <motion.div key={h.id}
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(idx, 10) * 0.03 }}
                  onClick={() => focusHospital(h)}
                  className={`bg-white rounded-2xl p-5 shadow-sm border cursor-pointer transition-all hover:shadow-md ${activeId === h.id ? 'border-blue-500 ring-2 ring-blue-100' : 'border-slate-100'}`}
                >
                  <div className="flex items-start gap-3">
                    {ranked && (
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-black shrink-0 ${idx === 0 ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{idx + 1}</div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="text-lg font-extrabold text-slate-800 leading-snug">{h.name}</h3>
                        <span className="text-sm font-black text-blue-700 whitespace-nowrap flex items-center gap-1"><Navigation className="w-3.5 h-3.5" />{formatKm(h.distance_km)}</span>
                      </div>
                      {h.address && <p className="text-sm text-slate-500 mt-0.5 line-clamp-2">{h.address}</p>}
                      <div className="mt-2"><HospitalBadges hospital={h} /></div>

                      {h.match ? (
                        <div className="mt-3">
                          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                            Lists {h.match.required_met} of {h.match.required_total} needed
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {h.match.required.map((r) => <CapabilityChip key={r.code} {...r} />)}
                          </div>
                        </div>
                      ) : h.capabilities.length > 0 ? (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {h.capabilities.slice(0, 5).map((c) => <CapabilityChip key={c.code} {...c} />)}
                          {h.capabilities.length > 5 && <span className="text-[11px] font-bold text-slate-500 px-2 py-1">+{h.capabilities.length - 5} more</span>}
                        </div>
                      ) : (
                        <p className="mt-3 text-xs text-slate-500 flex items-center gap-1.5"><Info className="w-3.5 h-3.5" /> No facility data published for this hospital.</p>
                      )}

                      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                        {h.phone ? (
                          <a href={`tel:${h.phone}`} onClick={(e) => e.stopPropagation()} className="text-sm font-bold text-green-700 flex items-center gap-1.5 mr-auto">
                            <Phone className="w-4 h-4" /> {h.phone}
                          </a>
                        ) : <span className="text-xs text-slate-400 mr-auto">Phone not listed</span>}
                        <a href={directionsUrl(h)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
                          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center gap-1.5">
                          <ExternalLink className="w-3.5 h-3.5" /> Directions
                        </a>
                        <button type="button" onClick={(e) => toggleCompare(e, h.id)}
                          className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${compareIds.includes(h.id) ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 text-slate-700 hover:bg-blue-50'}`}>
                          <Scale className="w-3.5 h-3.5" /> {compareIds.includes(h.id) ? 'Comparing' : 'Compare'}
                        </button>
                        <button onClick={(e) => openBooking(e, h)}
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-black rounded-xl flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" /> Book
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))
            )}
            {!isLoading && hospitals.length > 0 && (
              <p className="text-xs text-slate-400 flex items-start gap-1.5 px-1">
                <Database className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                Data from OpenStreetMap, CGHS, the National Hospital Directory, NABH and PM-JAY public lists. "Not listed" means no public source mentions it — call the hospital to check.
              </p>
            )}
          </div>
        </div>

        {/* Right: map */}
        <div className="w-full lg:w-1/2 xl:w-5/12 z-0">
          <div className="lg:sticky lg:top-24 h-[420px] lg:h-[calc(100vh-120px)] w-full rounded-3xl overflow-hidden shadow-lg border-4 border-white bg-slate-100 relative">
            <MapContainer center={PUNE} zoom={12} style={{ height: '100%', width: '100%', zIndex: 0 }} zoomControl={false}>
              <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              <MapUpdater center={mapCenter} />
              {result?.origin && !result.origin.is_default && (
                <Marker position={[result.origin.lat, result.origin.lng]}>
                  <Popup><div className="font-bold text-blue-600">📍 {result.origin.label}</div></Popup>
                </Marker>
              )}
              {hospitals.map((h, idx) => (
                <Marker key={h.id} position={[h.lat, h.lng]} ref={(ref) => { markerRefs.current[h.id] = ref; }}
                  eventHandlers={{ click: () => setActiveId(h.id) }}>
                  <Popup>
                    <div className="min-w-[160px]">
                      <div className="font-bold text-sm text-slate-800">{ranked ? `${idx + 1}. ` : ''}{h.name}</div>
                      <div className="text-xs text-slate-500 my-1">{formatKm(h.distance_km)} away{h.match ? ` · ${h.match.required_met}/${h.match.required_total} needed` : ''}</div>
                      <a href={directionsUrl(h)} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-blue-700">Directions →</a>
                    </div>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          </div>
        </div>
      </div>

      {bookingHospital && (
        <BookingModal hospital={bookingHospital}
          defaultNotes={conditionInfo ? `Referred by the ArogyaConnect symptom checker (${conditionInfo.name}).` : ''}
          onClose={() => setBookingHospital(null)} />
      )}

      {compareIds.length > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 bg-slate-900/95 text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-4 max-w-xl w-[92%]">
          <Scale className="w-5 h-5 text-blue-400 shrink-0" />
          <p className="text-sm font-bold flex-1">{compareIds.length} selected {compareIds.length < 2 && <span className="font-normal text-slate-300">— pick at least 2</span>}</p>
          <button onClick={goCompare} disabled={compareIds.length < 2}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 font-black rounded-xl text-xs flex items-center gap-1">
            Compare <ChevronRight className="w-4 h-4" />
          </button>
          <button onClick={() => setCompareIds([])} className="p-1.5 text-slate-400 hover:text-white" aria-label="Clear selection"><X className="w-4 h-4" /></button>
        </div>
      )}
    </div>
  );
}
