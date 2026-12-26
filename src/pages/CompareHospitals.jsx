import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Scale, Search, Plus, X, Calendar, Phone, ExternalLink, Trophy, Info, ArrowLeft, Siren } from 'lucide-react';
import { HospitalBadges, StatusLegend } from '../components/HospitalBits';
import { API, STATUS, directionsUrl, formatKm } from '../lib/hospitalUtils';
import BookingModal from '../components/BookingModal';

// Side-by-side comparison of up to 4 hospitals, for a chosen condition.
// Every cell is a fact from a public source, or "not listed" — nothing estimated.

function StatusCell({ status, source }) {
  const s = STATUS[status] || STATUS.not_listed;
  return (
    <div className="flex items-start gap-1.5" title={source ? `Source: ${source}` : 'Not listed in public data'}>
      <s.icon className={`w-4 h-4 shrink-0 mt-0.5 ${s.iconCls}`} />
      <div>
        <div className={`text-sm font-bold ${status === 'not_listed' ? 'text-slate-400' : 'text-slate-800'}`}>{s.word}</div>
        {source && <div className="text-[11px] text-slate-500 leading-tight">{source}</div>}
      </div>
    </div>
  );
}

export default function CompareHospitals() {
  const navigate = useNavigate();
  const location = useLocation();
  const params = new URLSearchParams(location.search);

  const [ids, setIds] = useState(() => (params.get('ids') || '').split(',').map(Number).filter(Number.isInteger));
  const [condition, setCondition] = useState(params.get('condition') || '');
  const [specialty, setSpecialty] = useState(params.get('specialty') || '');
  const lat = params.get('lat');
  const lng = params.get('lng');

  const [meta, setMeta] = useState({ conditions: [], specialties: [] });
  const [response, setResponse] = useState(null); // { key, data } or { key, error }
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerResults, setPickerResults] = useState([]);
  const [bookingHospital, setBookingHospital] = useState(null);

  useEffect(() => {
    fetch(`${API}/hospitals/meta`).then((r) => r.json()).then(setMeta).catch(() => {});
  }, []);

  // Keep the URL in sync so a comparison can be shared or reloaded.
  useEffect(() => {
    const q = new URLSearchParams();
    if (ids.length) q.set('ids', ids.join(','));
    if (condition) q.set('condition', condition);
    if (specialty) q.set('specialty', specialty);
    if (lat && lng) { q.set('lat', lat); q.set('lng', lng); }
    navigate(`/compare-hospitals?${q}`, { replace: true });
  }, [ids, condition, specialty, lat, lng, navigate]);

  const requestKey = (() => {
    if (!ids.length) return '';
    const q = new URLSearchParams({ ids: ids.join(',') });
    if (condition) q.set('condition', condition);
    if (specialty) q.set('specialty', specialty);
    if (lat && lng) { q.set('lat', lat); q.set('lng', lng); }
    return q.toString();
  })();

  useEffect(() => {
    if (!requestKey) return undefined;
    let cancelled = false;
    fetch(`${API}/hospitals/compare?${requestKey}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Could not load the comparison'))))
      .then((d) => { if (!cancelled) setResponse({ key: requestKey, data: d }); })
      .catch((err) => { if (!cancelled) setResponse({ key: requestKey, error: err.message }); });
    return () => { cancelled = true; };
  }, [requestKey]);

  const loading = !!requestKey && response?.key !== requestKey;
  const data = requestKey && response?.key === requestKey ? response.data : null;
  const error = requestKey && response?.key === requestKey ? response.error || '' : '';

  const searchPicker = async (e) => {
    e.preventDefault();
    if (!pickerQuery.trim()) return;
    const q = new URLSearchParams({ q: pickerQuery.trim(), limit: '8' });
    if (lat && lng) { q.set('lat', lat); q.set('lng', lng); }
    const r = await fetch(`${API}/hospitals/search?${q}`);
    const d = await r.json();
    setPickerResults(d.hospitals || []);
  };

  const hospitals = useMemo(() => data?.hospitals || [], [data]);
  const ranked = data?.ranking === 'capability';
  const best = ranked && hospitals.length > 1 ? hospitals[0] : null;

  // Rows: required facilities, then helpful ones, then every other capability any hospital lists.
  const rows = useMemo(() => {
    if (!hospitals.length) return [];
    const req = data?.requirements?.required || [];
    const pref = data?.requirements?.preferred || [];
    const shown = new Set([...req, ...pref].map((r) => r.code));
    const others = new Map();
    for (const h of hospitals) for (const c of h.capabilities) if (!shown.has(c.code)) others.set(c.code, c.label);
    const statusOf = (h, code) => {
      const c = h.capabilities.find((x) => x.code === code);
      return c ? { status: c.status, source: c.source } : { status: 'not_listed', source: '' };
    };
    return [
      ...req.map((r) => ({ group: 'Needed', code: r.code, label: r.label, cells: hospitals.map((h) => statusOf(h, r.code)) })),
      ...pref.map((r) => ({ group: 'Helpful', code: r.code, label: r.label, cells: hospitals.map((h) => statusOf(h, r.code)) })),
      ...[...others].sort((a, b) => a[1].localeCompare(b[1]))
        .map(([code, label]) => ({ group: 'Other', code, label, cells: hospitals.map((h) => statusOf(h, code)) })),
    ];
  }, [hospitals, data]);

  const openBooking = (h) => {
    if (!localStorage.getItem('arogya_auth_token')) { navigate('/login'); return; }
    setBookingHospital(h);
  };

  return (
    <div className="bg-slate-50 min-h-screen py-6 px-4 lg:px-8">
      <div className="max-w-[1400px] mx-auto flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link to="/hospitals" className="text-sm font-bold text-blue-700 flex items-center gap-1 mb-2"><ArrowLeft className="w-4 h-4" /> Back to hospitals</Link>
            <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-3"><Scale className="w-8 h-8 text-blue-600" /> Compare Hospitals</h1>
            <p className="text-slate-500 mt-1 font-medium">Side by side, for what you need — using only published facts.</p>
          </div>
        </div>

        {/* Controls */}
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label htmlFor="c-condition" className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">Compare for</label>
            <select id="c-condition" value={condition} onChange={(e) => setCondition(e.target.value)}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:ring-2 focus:ring-blue-500 outline-none">
              <option value="">General comparison</option>
              {meta.conditions.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="c-specialty" className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">Specialty</label>
            <select id="c-specialty" value={specialty} onChange={(e) => setSpecialty(e.target.value)}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:ring-2 focus:ring-blue-500 outline-none">
              <option value="">Any specialty</option>
              {meta.specialties.map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}
            </select>
          </div>
          <form onSubmit={searchPicker}>
            <label htmlFor="c-add" className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">Add a hospital ({ids.length}/4)</label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input id="c-add" value={pickerQuery} onChange={(e) => setPickerQuery(e.target.value)} disabled={ids.length >= 4}
                placeholder={ids.length >= 4 ? 'Maximum 4 hospitals' : 'Type a name and press Enter'}
                className="w-full pl-9 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-60" />
            </div>
          </form>
          {pickerResults.length > 0 && (
            <div className="md:col-span-3 flex flex-wrap gap-2">
              {pickerResults.map((h) => (
                <button key={h.id} disabled={ids.includes(h.id) || ids.length >= 4}
                  onClick={() => { setIds([...ids, h.id]); setPickerResults([]); setPickerQuery(''); }}
                  className="px-3 py-1.5 rounded-xl text-sm font-bold border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 disabled:opacity-40 flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> {h.name} <span className="font-normal text-blue-500">{formatKm(h.distance_km)}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {data?.condition?.urgency === 'emergency' && (
          <div className="bg-red-600 text-white rounded-2xl p-4 flex items-center gap-3">
            <Siren className="w-6 h-6 shrink-0" />
            <p className="font-semibold">In an emergency, call <a href="tel:108" className="underline font-extrabold">108</a> or <a href="tel:112" className="underline font-extrabold">112</a> — don't spend time comparing.</p>
          </div>
        )}

        {!ids.length && (
          <div className="py-16 text-center bg-white rounded-2xl border border-dashed border-slate-300">
            <Scale className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-slate-700">No hospitals selected</h3>
            <p className="text-slate-500">Add hospitals above, or pick them on the <Link to="/hospitals" className="text-blue-700 font-bold">Hospitals</Link> page with "Compare".</p>
          </div>
        )}

        {error && <div className="bg-red-50 text-red-700 border border-red-100 rounded-xl p-4 font-semibold">{error}</div>}
        {loading && <div className="text-slate-500 font-medium">Loading comparison…</div>}

        {hospitals.length > 0 && (
          <>
            {best && (
              <div className="bg-green-50 border border-green-200 rounded-2xl p-4 flex gap-3 text-green-900">
                <Trophy className="w-5 h-5 shrink-0 text-green-600 mt-0.5" />
                <p><strong>{best.name}</strong> is the best match{data.condition ? ` for ${data.condition.name.toLowerCase()}` : ''}: it lists {best.match.required_met} of {best.match.required_total} needed facilities{best.distance_km != null ? ` and is ${formatKm(best.distance_km)} away` : ''}.</p>
              </div>
            )}
            {ranked && <StatusLegend />}

            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-100">
                    <th className="w-48 p-4 text-left align-bottom text-xs font-bold text-slate-400 uppercase tracking-wider">Hospital</th>
                    {hospitals.map((h) => (
                      <th key={h.id} className={`p-4 text-left align-top ${best?.id === h.id ? 'bg-green-50/60' : ''}`}>
                        <div className="flex items-start justify-between gap-2">
                          <Link to={`/hospitals/${h.id}`} className="text-base font-extrabold text-slate-800 leading-snug hover:text-blue-700 hover:underline">{h.name}</Link>
                          <button onClick={() => setIds(ids.filter((x) => x !== h.id))} className="text-slate-400 hover:text-red-600 p-0.5" aria-label={`Remove ${h.name}`}><X className="w-4 h-4" /></button>
                        </div>
                        {ranked && <div className="text-xs font-bold text-blue-700 mt-1">Match score {h.score}/100</div>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-slate-50">
                    <td className="p-4 text-sm font-semibold text-slate-600">Distance</td>
                    {hospitals.map((h) => <td key={h.id} className="p-4 text-sm font-bold text-slate-800">{lat && lng ? formatKm(h.distance_km) : <span className="text-slate-400 font-normal">from central Pune: {formatKm(h.distance_km)}</span>}</td>)}
                  </tr>
                  <tr className="border-b border-slate-50">
                    <td className="p-4 text-sm font-semibold text-slate-600">Accreditation & schemes</td>
                    {hospitals.map((h) => <td key={h.id} className="p-4">{(h.nabh?.status || h.schemes.length || h.emergency_24x7) ? <HospitalBadges hospital={h} /> : <span className="text-sm text-slate-400">None listed</span>}</td>)}
                  </tr>
                  {ranked && (
                    <tr className="border-b border-slate-100 bg-slate-50/50">
                      <td className="p-4 text-sm font-semibold text-slate-600">Needed facilities listed</td>
                      {hospitals.map((h) => (
                        <td key={h.id} className="p-4">
                          <div className="text-lg font-black text-slate-800">{h.match.required_met} / {h.match.required_total}</div>
                          <div className="w-full h-2 bg-slate-100 rounded-full mt-1 overflow-hidden">
                            <div className="h-full bg-green-500" style={{ width: `${(h.match.required_met / h.match.required_total) * 100}%` }} />
                          </div>
                        </td>
                      ))}
                    </tr>
                  )}
                  {rows.map((row, i) => (
                    <tr key={row.code} className="border-b border-slate-50">
                      <td className="p-4 text-sm text-slate-700">
                        {(i === 0 || rows[i - 1].group !== row.group) && (
                          <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">{row.group === 'Needed' ? 'Needed' : row.group === 'Helpful' ? 'Helpful' : 'Other facilities & specialties'}</div>
                        )}
                        <span className="font-semibold">{row.label}</span>
                      </td>
                      {row.cells.map((c, j) => <td key={j} className="p-4"><StatusCell {...c} /></td>)}
                    </tr>
                  ))}
                  <tr className="border-b border-slate-50">
                    <td className="p-4 text-sm font-semibold text-slate-600">Contact</td>
                    {hospitals.map((h) => (
                      <td key={h.id} className="p-4 text-sm">
                        {h.phone ? <a href={`tel:${h.phone}`} className="font-bold text-green-700 flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {h.phone}</a> : <span className="text-slate-400">Phone not listed</span>}
                        {h.website && <a href={h.website} target="_blank" rel="noopener noreferrer" className="text-blue-700 text-xs flex items-center gap-1 mt-1">Website <ExternalLink className="w-3 h-3" /></a>}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-4" />
                    {hospitals.map((h) => (
                      <td key={h.id} className="p-4">
                        <div className="flex flex-col gap-2">
                          <button onClick={() => openBooking(h)} className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl flex items-center justify-center gap-1.5"><Calendar className="w-4 h-4" /> Book</button>
                          <a href={directionsUrl(h)} target="_blank" rel="noopener noreferrer" className="w-full py-2 border border-slate-200 text-slate-700 text-sm font-bold rounded-xl flex items-center justify-center gap-1.5 hover:bg-slate-50"><ExternalLink className="w-4 h-4" /> Directions</a>
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>

            {!ranked && (
              <p className="text-sm text-slate-500 flex items-center gap-1.5"><Info className="w-4 h-4" /> Choose a condition or specialty above to see which hospital fits best.</p>
            )}
            <p className="text-xs text-slate-400 flex items-start gap-1.5">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              ArogyaConnect does not show prices, wait times or ratings, because hospitals do not publish them reliably. "Not listed" means no public source mentions it — call the hospital to check.
            </p>
          </>
        )}
      </div>

      {bookingHospital && <BookingModal hospital={bookingHospital} onClose={() => setBookingHospital(null)} />}
    </div>
  );
}
