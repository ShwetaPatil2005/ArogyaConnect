import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Phone, Siren, HeartPulse, Brain, Wind, Car, Baby, Flame, Skull, HelpCircle,
  Navigation, Share2, MapPin, ExternalLink, ArrowLeft, Copy, Check,
} from 'lucide-react';
import { API, directionsUrl, formatKm } from '../lib/hospitalUtils';
import { CapabilityChip } from '../components/HospitalBits';

// Emergency Mode: call first, then the right hospital, first aid, and sharing location.
const EMERGENCIES = [
  { code: 'heart_attack', title: 'Chest pain / heart', icon: HeartPulse },
  { code: 'stroke', title: 'Stroke signs', hint: 'Face drooping, arm weakness, slurred speech', icon: Brain },
  { code: 'breathing_emergency', title: 'Can\'t breathe', icon: Wind },
  { code: 'major_trauma', title: 'Accident / heavy bleeding', icon: Car },
  { code: 'pregnancy_emergency', title: 'Pregnancy emergency', icon: Baby },
  { code: 'child_emergency', title: 'Baby or child', icon: Baby },
  { code: 'burns', title: 'Serious burn', icon: Flame },
  { code: 'poisoning', title: 'Poison / snake bite', icon: Skull },
  { code: 'other', title: 'Something else', icon: HelpCircle },
];

export default function Emergency() {
  const [selected, setSelected] = useState(null);
  const [guide, setGuide] = useState({});
  const [position, setPosition] = useState(null);
  const canGeolocate = typeof navigator !== 'undefined' && 'geolocation' in navigator;
  const [locationState, setLocationState] = useState(canGeolocate ? 'locating' : 'denied'); // locating | ok | denied
  const [response, setResponse] = useState(null); // { key, data }
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch(`${API}/triage/first-aid`).then((r) => r.json()).then(setGuide).catch(() => {});
  }, []);

  // State is only set in the callbacks.
  const requestPosition = useCallback(() => {
    navigator.geolocation.getCurrentPosition(
      (pos) => { setPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setLocationState('ok'); },
      () => setLocationState('denied'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  }, []);

  // Start locating immediately: in an emergency every second counts.
  useEffect(() => { if (canGeolocate) requestPosition(); }, [canGeolocate, requestPosition]);

  const requestKey = selected ? (() => {
    const q = new URLSearchParams({ limit: '3' });
    if (selected === 'other') q.set('specialty', 'emergency_24x7'); else q.set('condition', selected);
    if (position) { q.set('lat', position.lat); q.set('lng', position.lng); }
    return q.toString();
  })() : '';

  useEffect(() => {
    if (!requestKey) return undefined;
    let cancelled = false;
    fetch(`${API}/hospitals/search?${requestKey}`)
      .then((r) => r.json())
      .then((data) => { if (!cancelled) setResponse({ key: requestKey, data }); })
      .catch(() => { if (!cancelled) setResponse({ key: requestKey, data: null }); });
    return () => { cancelled = true; };
  }, [requestKey]);

  const loadingHospitals = !!requestKey && response?.key !== requestKey;
  const result = response?.key === requestKey ? response.data : null;
  const info = selected && selected !== 'other' ? guide[selected] : null;

  const mapLink = position ? `https://maps.google.com/?q=${position.lat.toFixed(6)},${position.lng.toFixed(6)}` : '';
  const shareText = `I need help — this is an emergency. My location: ${mapLink}`;

  const shareLocation = async () => {
    if (!position) return;
    if (navigator.share) {
      try { await navigator.share({ title: 'My location', text: shareText }); return; } catch { /* cancelled */ }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener');
  };

  const copyLocation = async () => {
    try { await navigator.clipboard.writeText(shareText); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
  };

  return (
    <div className="bg-slate-50 min-h-screen pb-16">
      {/* Call first */}
      <div className="bg-red-600 text-white px-4 py-8">
        <div className="max-w-3xl mx-auto text-center">
          <Siren className="w-12 h-12 mx-auto mb-3" />
          <h1 className="text-3xl sm:text-4xl font-extrabold mb-2">Emergency</h1>
          <p className="text-red-100 mb-6 font-medium">Call an ambulance first. The ambulance team can start treatment on the way.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a href="tel:108" className="bg-white text-red-700 rounded-2xl py-5 text-2xl font-black flex items-center justify-center gap-3 shadow-lg hover:bg-red-50">
              <Phone className="w-7 h-7" /> 108 <span className="text-base font-bold">Ambulance</span>
            </a>
            <a href="tel:112" className="bg-red-800 text-white rounded-2xl py-5 text-2xl font-black flex items-center justify-center gap-3 shadow-lg hover:bg-red-900 border-2 border-red-400">
              <Phone className="w-7 h-7" /> 112 <span className="text-base font-bold">Emergency</span>
            </a>
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 mt-6 flex flex-col gap-5">
        {/* Location */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <MapPin className={`w-5 h-5 ${locationState === 'ok' ? 'text-green-600' : 'text-slate-400'}`} />
            <p className="flex-1 text-sm font-semibold text-slate-700">
              {locationState === 'locating' && 'Finding your location…'}
              {locationState === 'ok' && 'Location found — hospitals are sorted from where you are.'}
              {locationState === 'denied' && 'Location not available. Hospitals are shown from central Pune.'}
            </p>
            {locationState === 'denied' && (
              canGeolocate && <button onClick={() => { setLocationState('locating'); requestPosition(); }} className="text-sm font-bold text-blue-700">Try again</button>
            )}
          </div>
          {position && (
            <div className="flex flex-wrap gap-2 mt-3">
              <button onClick={shareLocation} className="px-4 py-2.5 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl flex items-center gap-2">
                <Share2 className="w-4 h-4" /> Share my location with family
              </button>
              <button onClick={copyLocation} className="px-4 py-2.5 border border-slate-200 text-slate-700 font-bold rounded-xl flex items-center gap-2 hover:bg-slate-50">
                {copied ? <><Check className="w-4 h-4 text-green-600" /> Copied</> : <><Copy className="w-4 h-4" /> Copy location</>}
              </button>
            </div>
          )}
        </div>

        {/* What's happening */}
        <div>
          <h2 className="text-lg font-extrabold text-slate-800 mb-3">What is happening?</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {EMERGENCIES.map((e) => (
              <button key={e.code} onClick={() => setSelected(e.code)}
                className={`p-4 rounded-2xl border-2 text-left transition-all ${selected === e.code ? 'border-red-600 bg-red-50' : 'border-slate-200 bg-white hover:border-red-300'}`}>
                <e.icon className={`w-7 h-7 mb-2 ${selected === e.code ? 'text-red-600' : 'text-slate-500'}`} />
                <div className="font-bold text-slate-800 leading-tight">{e.title}</div>
                {e.hint && <div className="text-xs text-slate-500 mt-1">{e.hint}</div>}
              </button>
            ))}
          </div>
        </div>

        {/* First aid */}
        {info && (
          <div className="bg-white rounded-2xl p-5 border-2 border-red-200 shadow-sm">
            <h2 className="text-lg font-extrabold text-red-700 mb-3">What to do now — {info.label.toLowerCase()}</h2>
            <ol className="list-decimal list-inside space-y-2.5 text-slate-800 font-medium">
              {info.first_aid.map((s, i) => <li key={i} className="leading-relaxed">{s}</li>)}
            </ol>
            {info.source && (
              <a href={info.source.url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-700 mt-3 inline-flex items-center gap-1">
                Source: {info.source.publisher} — {info.source.title} <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}

        {/* Hospitals */}
        {selected && (
          <div>
            <h2 className="text-lg font-extrabold text-slate-800 mb-1">Hospitals that can treat this</h2>
            {result?.requirements && (
              <p className="text-sm text-slate-500 mb-3">Needs: {result.requirements.required.map((r) => r.label).join(', ')}</p>
            )}
            {loadingHospitals && <p className="text-slate-500">Finding hospitals…</p>}
            {result && (
              <div className="flex flex-col gap-3">
                {result.hospitals.map((h, i) => (
                  <div key={h.id} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <Link to={`/hospitals/${h.id}`} className="text-lg font-extrabold text-slate-800 hover:text-blue-700">{i + 1}. {h.name}</Link>
                      <span className="font-black text-blue-700 whitespace-nowrap">{formatKm(h.distance_km)}</span>
                    </div>
                    {h.match && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {h.match.required.map((r) => <CapabilityChip key={r.code} {...r} />)}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2 mt-3">
                      {h.phone ? (
                        <a href={`tel:${h.phone}`} className="py-3 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl flex items-center justify-center gap-2">
                          <Phone className="w-4 h-4" /> Call hospital
                        </a>
                      ) : <span className="py-3 bg-slate-100 text-slate-400 font-bold rounded-xl flex items-center justify-center text-sm">Phone not listed</span>}
                      <a href={directionsUrl(h)} target="_blank" rel="noopener noreferrer"
                        className="py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl flex items-center justify-center gap-2">
                        <Navigation className="w-4 h-4" /> Directions
                      </a>
                    </div>
                  </div>
                ))}
                <p className="text-xs text-slate-500">
                  Ranked by the facilities this emergency needs, then distance. Facility data comes from public lists and may be incomplete — if you can, call ahead.
                </p>
                <Link to={`/hospitals?${selected === 'other' ? 'specialty=emergency_24x7' : `condition=${selected}`}`} className="text-sm font-bold text-blue-700">See more hospitals →</Link>
              </div>
            )}
          </div>
        )}

        <Link to="/symptom-checker" className="text-sm font-bold text-slate-500 flex items-center gap-1 mt-2">
          <ArrowLeft className="w-4 h-4" /> Not sure if it's an emergency? Use the Symptom Checker
        </Link>
      </div>
    </div>
  );
}
