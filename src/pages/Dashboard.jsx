import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User, Calendar, Stethoscope, MapPin, Siren, Phone, Navigation, FileText, Star, CheckCircle2, ChevronRight, Clock,
} from 'lucide-react';
import { API, directionsUrl } from '../lib/hospitalUtils';
import { readLastTriage } from '../lib/triageStore';

const URGENCY_CHIP = {
  emergency: 'bg-red-100 text-red-700',
  urgent: 'bg-orange-100 text-orange-700',
  soon: 'bg-amber-100 text-amber-800',
  self_care: 'bg-green-100 text-green-700',
};
const URGENCY_LABEL = { emergency: 'Emergency', urgent: 'See a doctor today', soon: 'See a doctor soon', self_care: 'Self-care' };
const OUTCOMES = [
  { value: 'treated', label: 'I was treated there' },
  { value: 'referred_elsewhere', label: 'They sent me to another hospital' },
  { value: 'admitted', label: 'I was admitted' },
  { value: 'other', label: 'Something else' },
];

const fmtDate = (d) => new Date(d).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const one = (v) => (Array.isArray(v) ? v[0] || null : v || null);

function FeedbackForm({ appointment, token, onSaved }) {
  const [wait, setWait] = useState('');
  const [outcome, setOutcome] = useState('');
  const [rating, setRating] = useState(0);
  const [comments, setComments] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!outcome) { setError('Please tell us what happened at the visit.'); return; }
    setSaving(true);
    setError('');
    try {
      const r = await fetch(`${API}/appointments/${appointment.id}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ wait_minutes: wait === '' ? null : Number(wait), outcome, rating: rating || null, comments }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Could not save');
      onSaved(data.feedback);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-3 bg-slate-50 rounded-xl p-4 border border-slate-100 space-y-3">
      <p className="text-sm font-bold text-slate-700">How did the visit go? <span className="font-normal text-slate-500">Your answers help other patients — no hospital publishes this.</span></p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={`o-${appointment.id}`} className="text-xs font-bold text-slate-500 block mb-1">What happened?</label>
          <select id={`o-${appointment.id}`} value={outcome} onChange={(e) => setOutcome(e.target.value)} className="w-full p-2.5 bg-white border border-slate-200 rounded-lg">
            <option value="">Choose…</option>
            {OUTCOMES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`w-${appointment.id}`} className="text-xs font-bold text-slate-500 block mb-1">How long did you wait? (minutes)</label>
          <input id={`w-${appointment.id}`} type="number" min="0" max="1440" value={wait} onChange={(e) => setWait(e.target.value)} className="w-full p-2.5 bg-white border border-slate-200 rounded-lg" placeholder="e.g. 30" />
        </div>
      </div>
      <div>
        <span className="text-xs font-bold text-slate-500 block mb-1">Overall experience (optional)</span>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" onClick={() => setRating(n === rating ? 0 : n)} aria-label={`${n} star${n > 1 ? 's' : ''}`}>
              <Star className={`w-6 h-6 ${n <= rating ? 'text-yellow-500 fill-yellow-500' : 'text-slate-300'}`} />
            </button>
          ))}
        </div>
      </div>
      <textarea value={comments} onChange={(e) => setComments(e.target.value)} maxLength={1000} placeholder="Anything else? (optional)"
        className="w-full p-2.5 bg-white border border-slate-200 rounded-lg h-16 resize-none" />
      {error && <p className="text-sm text-red-600 font-semibold">{error}</p>}
      <button type="submit" disabled={saving} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold rounded-lg text-sm">
        {saving ? 'Saving…' : 'Send feedback'}
      </button>
    </form>
  );
}

function AppointmentCard({ a, token, past, onFeedback }) {
  const h = a.hospitals;
  const feedback = one(a.visit_feedback);
  const [open, setOpen] = useState(false);
  return (
    <div className="p-4 border border-slate-100 rounded-2xl">
      <div className="flex flex-wrap items-start gap-3">
        <div className="w-11 h-11 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0"><Calendar className="w-5 h-5" /></div>
        <div className="flex-1 min-w-0">
          {h?.id ? <Link to={`/hospitals/${h.id}`} className="font-bold text-slate-800 hover:text-blue-700">{h.name}</Link>
            : <span className="font-bold text-slate-800">{h?.name || 'Hospital visit'}</span>}
          <p className="text-sm text-slate-600 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> {fmtDate(a.appointment_date)}</p>
          {a.notes && <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{a.notes}</p>}
        </div>
        <span className={`text-xs px-2.5 py-1 rounded-full font-bold ${past ? 'bg-slate-100 text-slate-600' : 'bg-blue-100 text-blue-700'}`}>{past ? 'Past' : 'Requested'}</span>
      </div>
      {!past && (
        <div className="flex flex-wrap gap-2 mt-3">
          {h?.phone && <a href={`tel:${h.phone}`} className="px-3 py-1.5 text-xs font-bold text-green-700 border border-green-200 rounded-lg flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> Call to confirm</a>}
          {h?.latitude && <a href={directionsUrl({ lat: h.latitude, lng: h.longitude })} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 text-xs font-bold text-slate-700 border border-slate-200 rounded-lg flex items-center gap-1"><Navigation className="w-3.5 h-3.5" /> Directions</a>}
        </div>
      )}
      {past && (feedback ? (
        <p className="mt-3 text-sm text-green-800 bg-green-50 rounded-lg px-3 py-2 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> Feedback sent{feedback.wait_minutes != null ? ` · waited ${feedback.wait_minutes} min` : ''}{feedback.rating ? ` · ${feedback.rating}★` : ''}
        </p>
      ) : open ? (
        <FeedbackForm appointment={a} token={token} onSaved={(fb) => { onFeedback(a.id, fb); setOpen(false); }} />
      ) : (
        <button onClick={() => setOpen(true)} className="mt-3 text-sm font-bold text-blue-700 flex items-center gap-1">Tell us how it went <ChevronRight className="w-4 h-4" /></button>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [token] = useState(() => localStorage.getItem('arogya_auth_token'));
  const [userName, setUserName] = useState('');
  const [appointments, setAppointments] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [history] = useState(() => {
    try { return JSON.parse(localStorage.getItem('arogya_symptom_history') || '[]').slice(-5).reverse(); } catch { return []; }
  });
  const [lastTriage] = useState(readLastTriage);

  useEffect(() => {
    if (!token) { navigate('/login'); return; }
    const headers = { Authorization: `Bearer ${token}` };
    Promise.all([
      fetch(`${API}/users/profile`, { headers }).then((r) => (r.ok ? r.json() : null)),
      fetch(`${API}/appointments/my-appointments`, { headers }).then((r) => (r.ok ? r.json() : [])),
    ]).then(([profile, appts]) => {
      const name = profile?.user?.user_metadata?.full_name || profile?.user?.email?.split('@')[0] || '';
      setUserName(name.split(' ')[0]);
      setAppointments(Array.isArray(appts) ? appts : []);
    }).catch(() => {}).finally(() => setLoaded(true));
  }, [token, navigate]);

  const now = new Date();
  const upcoming = appointments.filter((a) => new Date(a.appointment_date) >= now)
    .sort((a, b) => new Date(a.appointment_date) - new Date(b.appointment_date));
  const past = appointments.filter((a) => new Date(a.appointment_date) < now);

  const saveFeedback = (id, fb) => setAppointments((list) => list.map((a) => (a.id === id ? { ...a, visit_feedback: fb } : a)));

  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="bg-slate-50 min-h-screen py-6 px-4 lg:px-12">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex items-center gap-4">
          <div className="w-14 h-14 bg-blue-100 rounded-full flex items-center justify-center text-blue-600"><User className="w-7 h-7" /></div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">{greeting}{userName ? `, ${userName}` : ''}!</h1>
            <p className="text-slate-500">Your visits and symptom checks in one place.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link to="/emergency" className="p-5 rounded-2xl bg-red-600 hover:bg-red-700 text-white flex items-center gap-3 shadow-sm">
            <Siren className="w-8 h-8" /><div><div className="text-lg font-extrabold">Emergency</div><div className="text-sm text-red-100">Call 108 · nearest suitable hospital</div></div>
          </Link>
          <Link to="/symptom-checker" className="p-5 rounded-2xl bg-white border border-slate-100 hover:border-blue-300 flex items-center gap-3 shadow-sm">
            <Stethoscope className="w-8 h-8 text-blue-600" /><div><div className="text-lg font-extrabold text-slate-800">Check symptoms</div><div className="text-sm text-slate-500">How urgent is it?</div></div>
          </Link>
          <Link to="/hospitals" className="p-5 rounded-2xl bg-white border border-slate-100 hover:border-blue-300 flex items-center gap-3 shadow-sm">
            <MapPin className="w-8 h-8 text-green-600" /><div><div className="text-lg font-extrabold text-slate-800">Find a hospital</div><div className="text-sm text-slate-500">Ranked for what you need</div></div>
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <section className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm">
              <h2 className="text-xl font-bold text-slate-800 mb-4">Upcoming visits</h2>
              {!loaded ? <p className="text-slate-500">Loading…</p> : upcoming.length === 0 ? (
                <div className="text-center py-6 text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                  No upcoming visits. <Link to="/hospitals" className="text-blue-700 font-bold">Find a hospital</Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {upcoming.map((a) => <AppointmentCard key={a.id} a={a} token={token} past={false} onFeedback={saveFeedback} />)}
                  <p className="text-xs text-slate-400">ArogyaConnect saves your request; the hospital is not contacted automatically. Please call to confirm.</p>
                </div>
              )}
            </section>

            {past.length > 0 && (
              <section className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm">
                <h2 className="text-xl font-bold text-slate-800 mb-4">Past visits</h2>
                <div className="space-y-3">
                  {past.map((a) => <AppointmentCard key={a.id} a={a} token={token} past onFeedback={saveFeedback} />)}
                </div>
              </section>
            )}
          </div>

          <aside className="space-y-6">
            <section className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-800 mb-3">Recent symptom checks</h2>
              {history.length === 0 ? (
                <p className="text-sm text-slate-500">None yet. <Link to="/symptom-checker" className="text-blue-700 font-bold">Check your symptoms</Link></p>
              ) : (
                <ul className="space-y-3">
                  {history.map((h, i) => (
                    <li key={i} className="text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${URGENCY_CHIP[h.urgency] || 'bg-slate-100 text-slate-600'}`}>
                          {URGENCY_LABEL[h.urgency] || h.severity || 'Checked'}
                        </span>
                        <span className="text-xs text-slate-400">{new Date(h.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                      </div>
                      <p className="text-slate-700 mt-1 line-clamp-2">{h.symptoms}</p>
                      {h.department && <p className="text-xs text-slate-500">{h.department}</p>}
                    </li>
                  ))}
                </ul>
              )}
              {lastTriage && (
                <Link to="/doctor-summary" className="mt-4 w-full py-2.5 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2">
                  <FileText className="w-4 h-4" /> Latest doctor summary
                </Link>
              )}
              <p className="text-xs text-slate-400 mt-3">Symptom checks are stored only on this device.</p>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
