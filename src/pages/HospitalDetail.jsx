import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import '../lib/leafletSetup';
import {
  ArrowLeft, MapPin, Phone, Globe, Navigation, Calendar, ShieldCheck, Database, ExternalLink, Info, Landmark,
} from 'lucide-react';
import { API, STATUS, directionsUrl } from '../lib/hospitalUtils';
import { HospitalBadges, StatusLegend } from '../components/HospitalBits';
import BookingModal from '../components/BookingModal';

// Everything ArogyaConnect knows about one hospital, with where each fact came from.
function CapabilityRow({ c }) {
  const s = STATUS[c.status] || STATUS.not_listed;
  return (
    <li className="flex items-start gap-2.5 py-2 border-b border-slate-50 last:border-0">
      <s.icon className={`w-5 h-5 shrink-0 mt-0.5 ${s.iconCls}`} />
      <div>
        <div className="font-semibold text-slate-800">{c.label}</div>
        <div className="text-xs text-slate-500">{s.word} — {c.source}</div>
      </div>
    </li>
  );
}

const SCHEME_NAMES = { PMJAY: 'PM-JAY (Ayushman Bharat)', CGHS: 'CGHS (Central Government Health Scheme)' };

export default function HospitalDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [response, setResponse] = useState(null); // { id, data } or { id, error }
  const [booking, setBooking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/hospitals/${id}`)
      .then(async (r) => ({ ok: r.ok, body: await r.json() }))
      .then(({ ok, body }) => { if (!cancelled) setResponse(ok ? { id, data: body } : { id, error: body.error || 'Hospital not found' }); })
      .catch(() => { if (!cancelled) setResponse({ id, error: 'Server is not running. Please start the backend.' }); });
    return () => { cancelled = true; };
  }, [id]);

  const loading = response?.id !== id;
  const h = !loading ? response.data : null;
  const error = !loading ? response.error : '';

  if (loading) return <div className="max-w-5xl mx-auto px-4 py-10 text-slate-500">Loading…</div>;
  if (error) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-10">
        <p className="text-red-700 font-semibold mb-4">{error}</p>
        <Link to="/hospitals" className="text-blue-700 font-bold">← Back to hospitals</Link>
      </div>
    );
  }

  const facilities = h.capabilities.filter((c) => c.category !== 'specialty');
  const specialties = h.capabilities.filter((c) => c.category === 'specialty');

  return (
    <div className="bg-slate-50 min-h-screen py-6 px-4 lg:px-8">
      <div className="max-w-5xl mx-auto flex flex-col gap-5">
        <button onClick={() => navigate(-1)} className="text-sm font-bold text-blue-700 flex items-center gap-1 w-max"><ArrowLeft className="w-4 h-4" /> Back</button>

        {/* Header */}
        <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm flex flex-col md:flex-row gap-6">
          <div className="flex-1">
            <h1 className="text-3xl font-extrabold text-slate-800 leading-tight mb-2">{h.name}</h1>
            {h.address && <p className="text-slate-600 flex items-start gap-1.5 mb-3"><MapPin className="w-4 h-4 mt-1 shrink-0 text-red-500" /> {h.address}{h.pincode && !h.address.includes(h.pincode) ? `, ${h.pincode}` : ''}</p>}
            <HospitalBadges hospital={h} />
            <div className="flex flex-wrap gap-2 mt-5">
              {h.phone && <a href={`tel:${h.phone}`} className="px-4 py-2.5 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl flex items-center gap-2"><Phone className="w-4 h-4" /> {h.phone}</a>}
              <a href={directionsUrl(h)} target="_blank" rel="noopener noreferrer" className="px-4 py-2.5 border border-slate-200 text-slate-700 font-bold rounded-xl flex items-center gap-2 hover:bg-slate-50"><Navigation className="w-4 h-4" /> Directions</a>
              {h.website && <a href={h.website} target="_blank" rel="noopener noreferrer" className="px-4 py-2.5 border border-slate-200 text-slate-700 font-bold rounded-xl flex items-center gap-2 hover:bg-slate-50"><Globe className="w-4 h-4" /> Website</a>}
              <button onClick={() => (localStorage.getItem('arogya_auth_token') ? setBooking(true) : navigate('/login'))}
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl flex items-center gap-2"><Calendar className="w-4 h-4" /> Book a visit</button>
            </div>
            {!h.phone && <p className="text-xs text-slate-400 mt-3">Phone number not listed in public data.</p>}
          </div>
          <div className="w-full md:w-72 h-56 rounded-2xl overflow-hidden border border-slate-100 shrink-0">
            <MapContainer center={[h.lat, h.lng]} zoom={15} style={{ height: '100%', width: '100%' }} zoomControl={false} scrollWheelZoom={false}>
              <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              <Marker position={[h.lat, h.lng]} />
            </MapContainer>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Facilities */}
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm">
            <h2 className="text-lg font-extrabold text-slate-800 mb-1">Facilities</h2>
            {facilities.length ? <ul>{facilities.map((c) => <CapabilityRow key={c.code} c={c} />)}</ul>
              : <p className="text-sm text-slate-500">No facility data is published for this hospital.</p>}
          </div>
          {/* Specialties */}
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm">
            <h2 className="text-lg font-extrabold text-slate-800 mb-1">Specialties</h2>
            {specialties.length ? <ul>{specialties.map((c) => <CapabilityRow key={c.code} c={c} />)}</ul>
              : <p className="text-sm text-slate-500">No specialty data is published for this hospital.</p>}
          </div>
        </div>
        {h.capabilities.length > 0 && <StatusLegend />}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Accreditation & schemes */}
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm">
            <h2 className="text-lg font-extrabold text-slate-800 mb-3">Accreditation & government schemes</h2>
            <ul className="space-y-3 text-sm">
              <li className="flex items-start gap-2.5">
                <ShieldCheck className={`w-5 h-5 shrink-0 ${h.nabh.status ? 'text-emerald-600' : 'text-slate-300'}`} />
                <div>
                  <div className="font-semibold text-slate-800">NABH: {h.nabh.status || 'not listed'}</div>
                  {h.nabh.accreditation_no && <div className="text-xs text-slate-500">Number {h.nabh.accreditation_no} — source: NABH</div>}
                </div>
              </li>
              {h.schemes.length ? h.schemes.map((s) => (
                <li key={s.scheme} className="flex items-start gap-2.5">
                  <Landmark className="w-5 h-5 shrink-0 text-indigo-600" />
                  <div>
                    <div className="font-semibold text-slate-800">{SCHEME_NAMES[s.scheme] || s.scheme}</div>
                    <div className="text-xs text-slate-500">{s.valid_until ? `Empanelled until ${new Date(s.valid_until).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Listed as empanelled'}</div>
                  </div>
                </li>
              )) : <li className="text-slate-500">Not listed under PM-JAY or CGHS.</li>}
              {h.hfr_id && <li className="text-xs text-slate-500">National Health Facility Registry ID: <span className="font-mono">{h.hfr_id}</span></li>}
            </ul>
          </div>
          {/* Sources */}
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm">
            <h2 className="text-lg font-extrabold text-slate-800 mb-3 flex items-center gap-2"><Database className="w-5 h-5 text-slate-400" /> Where this information comes from</h2>
            <ul className="space-y-2.5 text-sm">
              {h.sources.map((s, i) => (
                <li key={i}>
                  <div className="font-semibold text-slate-800">{s.source}</div>
                  <div className="text-xs text-slate-500">
                    Listed as "{s.name_in_source}"{s.fetched_at ? ` · checked ${new Date(s.fetched_at).toLocaleDateString('en-IN')}` : ''}
                    {s.url && <> · <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-blue-700 inline-flex items-center gap-0.5">open <ExternalLink className="w-3 h-3" /></a></>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="text-xs text-slate-400 flex items-start gap-1.5">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          "Not listed" means no public source mentions it — the hospital may still offer it. Call to confirm before you travel. ArogyaConnect does not show prices, wait times or ratings.
        </p>
      </div>

      {booking && <BookingModal hospital={h} onClose={() => setBooking(false)} />}
    </div>
  );
}
