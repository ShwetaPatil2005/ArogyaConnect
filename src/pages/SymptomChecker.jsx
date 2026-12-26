import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, AlertTriangle, ArrowRight, Brain, Clock, ShieldAlert, FileText, CheckCircle,
  Phone, Siren, Stethoscope, BookOpen, HelpCircle, HeartPulse, ExternalLink, Info,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { saveLastTriage } from '../lib/triageStore';

const API = 'http://127.0.0.1:3001/api';

// Visual style per urgency level returned by the triage engine.
const URGENCY_STYLE = {
  emergency: { box: 'bg-red-600 text-white border-red-700', chip: 'bg-red-100 text-red-700', icon: Siren },
  urgent: { box: 'bg-orange-50 text-orange-900 border-orange-200', chip: 'bg-orange-100 text-orange-700', icon: AlertTriangle },
  soon: { box: 'bg-amber-50 text-amber-900 border-amber-200', chip: 'bg-amber-100 text-amber-800', icon: Clock },
  self_care: { box: 'bg-green-50 text-green-900 border-green-200', chip: 'bg-green-100 text-green-700', icon: HeartPulse },
};

// For the Dashboard's history (older entries used Low/Medium/High).
const SEVERITY_FOR_HISTORY = { emergency: 'High', urgent: 'High', soon: 'Medium', self_care: 'Low' };

function Section({ icon: Icon, title, children }) {
  return (
    <div>
      <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
        <Icon className="w-4 h-4" /> {title}
      </h3>
      {children}
    </div>
  );
}

function BulletList({ items, icon: Icon = CheckCircle, iconClass = 'text-green-500' }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item, idx) => (
        <li key={idx} className="flex gap-3 text-slate-700">
          <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${iconClass}`} />
          <span className="leading-relaxed">{item}</span>
        </li>
      ))}
    </ul>
  );
}

export default function SymptomChecker() {
  const [symptoms, setSymptoms] = useState('');
  const [age, setAge] = useState('');
  const [sex, setSex] = useState('');
  const [pregnant, setPregnant] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  // Fresh location each visit (a remembered one can be stale or wrong).
  const [userLocation, setUserLocation] = useState(null);
  const [nearbyHospitals, setNearbyHospitals] = useState([]);

  useEffect(() => {
    if (userLocation) return;
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const loc = [position.coords.latitude, position.coords.longitude];
          setUserLocation(loc);
        },
        (err) => console.error('Error getting location', err),
        { timeout: 5000 }
      );
    }
  }, [userLocation]);

  const locationQuery = userLocation ? `&lat=${userLocation[0]}&lng=${userLocation[1]}` : '';

  // Top matches from the ranking engine (condition + specialty aware).
  const fetchNearby = async (triage) => {
    try {
      const q = new URLSearchParams({ limit: '3' });
      if (triage.condition_code) q.set('condition', triage.condition_code);
      if (triage.specialty) q.set('specialty', triage.specialty);
      const res = await fetch(`${API}/hospitals/search?${q}${locationQuery}`);
      if (res.ok) {
        const data = await res.json();
        setNearbyHospitals((data.hospitals || []).map((h) => ({
          name: h.name, distance_km: h.distance_km, match: h.match,
        })));
      }
    } catch (err) {
      console.error('Error fetching hospitals:', err);
    }
  };

  const handleAnalyze = async () => {
    if (!symptoms.trim()) return;
    setIsAnalyzing(true);
    setError(null);
    setResults(null);
    setNearbyHospitals([]);

    try {
      const response = await fetch(`${API}/triage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symptoms,
          age: age === '' ? undefined : Number(age),
          sex: sex || undefined,
          pregnant: sex === 'female' ? pregnant : false,
        }),
      });
      const data = await response.json();

      if (!response.ok && !data.urgency) throw new Error(data.error || 'Could not check symptoms');
      if (data.not_medical) {
        setError(data.summary);
        return;
      }

      setResults(data);
      saveLastTriage({ symptoms, age, sex, pregnant: sex === 'female' && pregnant }, data);
      fetchNearby(data);

      try {
        const history = JSON.parse(localStorage.getItem('arogya_symptom_history') || '[]');
        history.push({
          date: new Date().toISOString(),
          symptoms,
          urgency: data.urgency,
          severity: SEVERITY_FOR_HISTORY[data.urgency] || 'Medium',
          department: data.specialty_label,
        });
        localStorage.setItem('arogya_symptom_history', JSON.stringify(history.slice(-50)));
      } catch { /* history is optional */ }
    } catch (err) {
      setError(err.message === 'Failed to fetch' ? 'Server is not running. Please start the backend.' : err.message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const style = results ? URGENCY_STYLE[results.urgency] || URGENCY_STYLE.soon : null;
  const UrgencyIcon = style?.icon;
  const hospitalsLink = results
    ? `/hospitals?specialty=${encodeURIComponent(results.specialty || '')}${results.condition_code ? `&condition=${results.condition_code}` : ''}${results.triage_id ? `&triage=${results.triage_id}` : ''}${locationQuery}`
    : '/hospitals';

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-80px)] py-8 px-4 sm:px-6 lg:px-12">
      <div className="max-w-7xl mx-auto flex flex-col lg:flex-row gap-8">

        {/* Input Panel */}
        <div className="w-full lg:w-1/2 flex flex-col h-full">
          <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-100 flex-1 flex flex-col">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center text-blue-600">
                <Stethoscope className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-slate-800">Symptom Checker</h1>
                <p className="text-slate-500">Find out how urgently to get care, and which doctor to see.</p>
              </div>
            </div>

            <div className="bg-red-50 border border-red-100 text-red-700 p-3 rounded-xl mb-5 text-sm font-semibold flex items-center gap-2">
              <Siren className="w-5 h-5 shrink-0" />
              In an emergency, don't wait — call <a href="tel:108" className="underline">108</a> or <a href="tel:112" className="underline">112</a>.
            </div>

            {error && (
              <div className="bg-amber-50 border border-amber-100 text-amber-800 p-4 rounded-xl mb-4 text-sm font-semibold flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                {error}
              </div>
            )}

            <label htmlFor="symptoms" className="text-sm font-semibold text-slate-700 mb-2 block">What are you feeling?</label>
            <textarea
              id="symptoms"
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              maxLength={2000}
              placeholder="e.g., Fever and body ache for 2 days, mild headache, no breathing trouble..."
              className="w-full h-48 p-5 bg-slate-50 border border-slate-200 rounded-2xl resize-none focus:ring-2 focus:ring-blue-500 outline-none transition-all font-medium text-slate-700 leading-relaxed"
            />
            <p className="text-xs text-slate-400 mt-2">Include how long you've had it, how bad it is, and anything that makes it better or worse.</p>

            <div className="grid grid-cols-2 gap-3 mt-5">
              <div>
                <label htmlFor="age" className="text-sm font-semibold text-slate-700 mb-1.5 block">Age <span className="font-normal text-slate-400">(optional)</span></label>
                <input
                  id="age" type="number" min="0" max="120" step="1" value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="Years"
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
              <div>
                <label htmlFor="sex" className="text-sm font-semibold text-slate-700 mb-1.5 block">Sex <span className="font-normal text-slate-400">(optional)</span></label>
                <select
                  id="sex" value={sex} onChange={(e) => { setSex(e.target.value); if (e.target.value !== 'female') setPregnant(false); }}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="">Prefer not to say</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>
            {sex === 'female' && (
              <label className="flex items-center gap-2 mt-3 text-sm text-slate-700 font-medium cursor-pointer">
                <input type="checkbox" checked={pregnant} onChange={(e) => setPregnant(e.target.checked)} className="w-4 h-4 accent-blue-600" />
                I am pregnant
              </label>
            )}

            <p className="text-xs text-slate-400 mt-5 flex items-start gap-1.5">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              This tool tells you how urgently to seek care. It does not diagnose and does not replace a doctor.
            </p>

            <button
              onClick={handleAnalyze}
              disabled={isAnalyzing || !symptoms.trim()}
              className="mt-6 w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold py-4 rounded-xl shadow-lg hover:shadow-blue-500/30 transition-all flex justify-center items-center gap-2"
            >
              {isAnalyzing ? (<><Activity className="w-5 h-5 animate-pulse" /> Checking...</>) : (<>Check Symptoms <ArrowRight className="w-5 h-5" /></>)}
            </button>
          </div>
        </div>

        {/* Results Panel */}
        <div className="w-full lg:w-1/2 flex flex-col">
          <AnimatePresence mode="wait">
            {!results && !isAnalyzing && (
              <motion.div
                key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="bg-slate-100/50 p-8 rounded-3xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center text-center h-full min-h-[400px]"
              >
                <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center text-slate-300 mb-6 shadow-sm">
                  <FileText className="w-10 h-10" />
                </div>
                <h3 className="text-xl font-bold text-slate-500 mb-2">Describe your symptoms</h3>
                <p className="text-slate-400 max-w-sm">You'll get an urgency level, the right type of doctor, and guidance from trusted sources such as the NHS and WHO.</p>
              </motion.div>
            )}

            {isAnalyzing && (
              <motion.div
                key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100 flex flex-col items-center justify-center text-center h-full min-h-[400px]"
              >
                <div className="relative w-24 h-24 mb-8">
                  <div className="absolute inset-0 border-4 border-blue-100 rounded-full" />
                  <div className="absolute inset-0 border-4 border-blue-600 rounded-full border-t-transparent animate-spin" />
                  <Brain className="w-8 h-8 text-blue-600 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-pulse" />
                </div>
                <h3 className="text-xl font-bold text-slate-800 mb-2">Checking for warning signs...</h3>
                <p className="text-slate-500">Safety rules run first, then guidance from trusted sources.</p>
              </motion.div>
            )}

            {results && !isAnalyzing && (
              <motion.div
                key="results" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                className="bg-white p-6 sm:p-8 rounded-3xl shadow-lg border border-slate-100 h-full flex flex-col gap-7"
              >
                {/* Urgency banner */}
                <div className={`rounded-2xl border p-5 ${style.box}`}>
                  <div className="flex items-center gap-3 mb-2">
                    <UrgencyIcon className="w-7 h-7 shrink-0" />
                    <h2 className="text-2xl font-extrabold">{results.urgency_label}</h2>
                  </div>
                  <p className="font-medium leading-relaxed">{results.summary}</p>
                  {results.urgency !== 'emergency' && results.summary !== results.urgency_advice && (
                    <p className="text-sm mt-2 opacity-80">{results.urgency_advice}</p>
                  )}
                  {results.emergency_numbers?.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-4">
                      {results.emergency_numbers.map((n) => (
                        <a key={n.number} href={`tel:${n.number}`}
                          className="bg-white text-red-700 font-extrabold px-4 py-2.5 rounded-xl flex items-center gap-2 shadow hover:bg-red-50">
                          <Phone className="w-4 h-4" /> {n.number} <span className="font-semibold text-sm">{n.label}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                {results.first_aid?.length > 0 && (
                  <Section icon={Siren} title="What to do right now">
                    <ol className="space-y-2.5 list-decimal list-inside text-slate-800 font-medium">
                      {results.first_aid.map((step, i) => <li key={i} className="leading-relaxed">{step}</li>)}
                    </ol>
                  </Section>
                )}

                {results.reasons?.length > 0 && (
                  <Section icon={Info} title="Why this level">
                    <BulletList items={results.reasons} icon={ArrowRight} iconClass="text-slate-400" />
                  </Section>
                )}

                {results.self_care?.length > 0 && (
                  <Section icon={HeartPulse} title="What you can do at home">
                    <BulletList items={results.self_care} />
                  </Section>
                )}

                {results.see_doctor_if?.length > 0 && (
                  <Section icon={AlertTriangle} title="Get medical help sooner if">
                    <BulletList items={results.see_doctor_if} icon={AlertTriangle} iconClass="text-orange-500" />
                  </Section>
                )}

                {results.follow_up_questions?.length > 0 && (
                  <Section icon={HelpCircle} title="For a better answer, add these details">
                    <ul className="space-y-1.5 text-slate-600 list-disc list-inside">
                      {results.follow_up_questions.map((q, i) => <li key={i}>{q}</li>)}
                    </ul>
                    <p className="text-xs text-slate-400 mt-2">Add them to your description on the left and check again.</p>
                  </Section>
                )}

                {/* Specialty + hospitals */}
                <div className="bg-blue-50 border border-blue-100 rounded-2xl p-5">
                  <h3 className="font-bold text-blue-900 mb-1">
                    {results.urgency === 'emergency' ? 'Emergency care needed' : 'Recommended specialty'}
                  </h3>
                  <p className="text-blue-800 font-semibold text-xl mb-4">{results.specialty_label}</p>
                  {nearbyHospitals.length > 0 && (
                    <>
                      <h4 className="text-xs font-bold text-blue-800 mb-2 uppercase tracking-wider">
                        {nearbyHospitals[0].match ? 'Best matches near you' : 'Nearest hospitals'}
                      </h4>
                      <div className="flex flex-col gap-2 mb-4">
                        {nearbyHospitals.map((h, idx) => (
                          <Link key={idx} to={`${hospitalsLink}&hospital=${encodeURIComponent(h.name)}`}
                            className="bg-white hover:border-blue-400 text-slate-800 text-sm px-3 py-2 rounded-xl border border-blue-100 transition-all flex items-center justify-between gap-2">
                            <span className="font-bold">{idx + 1}. {h.name}</span>
                            <span className="text-xs text-slate-500 whitespace-nowrap">
                              {h.match ? `${h.match.required_met}/${h.match.required_total} needed · ` : ''}{h.distance_km != null ? `${h.distance_km} km` : ''}
                            </span>
                          </Link>
                        ))}
                      </div>
                    </>
                  )}
                  <Link to={hospitalsLink}
                    className={`w-full font-bold py-3.5 rounded-xl transition-all flex justify-center items-center gap-2 ${results.urgency === 'emergency' ? 'bg-red-600 hover:bg-red-700 text-white' : 'bg-slate-900 hover:bg-slate-800 text-white'}`}>
                    {results.urgency === 'emergency' ? 'Find emergency hospitals' : 'Find hospitals & book'}
                    <ArrowRight className="w-5 h-5" />
                  </Link>
                </div>

                <Link to="/doctor-summary"
                  className="w-full py-3 border-2 border-slate-200 hover:border-blue-300 text-slate-700 font-bold rounded-xl flex justify-center items-center gap-2">
                  <FileText className="w-5 h-5" /> Doctor summary — print or share
                </Link>

                {results.sources?.length > 0 && (
                  <Section icon={BookOpen} title="Sources">
                    <ul className="space-y-1.5">
                      {results.sources.map((s) => (
                        <li key={s.id}>
                          <a href={s.url} target="_blank" rel="noopener noreferrer"
                            className="text-sm text-blue-700 hover:underline inline-flex items-center gap-1.5">
                            {s.publisher}: {s.title} <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </Section>
                )}

                <p className="text-xs text-slate-400 border-t border-slate-100 pt-4 flex items-start gap-1.5">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  {results.disclaimer}
                  {results.engine?.path === 'red_flag' && ' Emergency signs were detected by fixed safety rules.'}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
