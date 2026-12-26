import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  Siren, Stethoscope, MapPin, ShieldCheck, Database, ArrowRight, CheckCircle2, CircleHelp, CircleDot, Navigation,
} from 'lucide-react';
import { API } from '../lib/hospitalUtils';

const fade = { hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0 } };

// The example in the hero is illustrative; the real ranking runs on the Hospitals page.
function ExampleCard() {
  const rows = [
    { name: 'Nearest clinic', km: '0.4 km', met: '0 of 4', chips: [['24x7 Emergency', 'n'], ['Cath Lab', 'n'], ['Cardiology', 'n'], ['ICU', 'n']] },
    { name: 'Hospital B', km: '0.6 km', met: '4 of 4', best: true, chips: [['24x7 Emergency', 'l'], ['Cath Lab', 'l'], ['Cardiology', 'c'], ['ICU', 'c']] },
  ];
  const icon = { c: <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />, l: <CircleDot className="w-3.5 h-3.5 text-amber-500" />, n: <CircleHelp className="w-3.5 h-3.5 text-slate-400" /> };
  return (
    <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 p-5 sm:p-6">
      <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Example</div>
      <p className="font-bold text-slate-800 mb-4">"Chest pain spreading to my arm, sweating"</p>
      <div className="bg-red-600 text-white rounded-xl px-4 py-2.5 font-bold mb-4 flex items-center gap-2"><Siren className="w-5 h-5" /> Emergency — call 108 / 112</div>
      <p className="text-xs font-bold text-slate-500 mb-2">Needs: 24x7 emergency, cath lab, cardiology, ICU</p>
      <div className="space-y-2.5">
        {rows.map((r) => (
          <div key={r.name} className={`rounded-xl border p-3 ${r.best ? 'border-green-300 bg-green-50' : 'border-slate-200'}`}>
            <div className="flex justify-between text-sm font-bold text-slate-800">
              <span>{r.name}{r.best && <span className="ml-2 text-green-700">✓ best match</span>}</span>
              <span className="text-blue-700 flex items-center gap-1"><Navigation className="w-3 h-3" />{r.km}</span>
            </div>
            <div className="text-xs text-slate-500 mb-1.5">Lists {r.met} needed</div>
            <div className="flex flex-wrap gap-1">
              {r.chips.map(([t, s]) => <span key={t} className="inline-flex items-center gap-1 text-[11px] font-bold px-1.5 py-0.5 rounded border border-slate-200 bg-white">{icon[s]}{t}</span>)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  const [count, setCount] = useState(null);
  useEffect(() => {
    fetch(`${API}/hospitals/meta`).then((r) => r.json()).then((m) => setCount(m.hospital_count)).catch(() => {});
  }, []);

  return (
    <div className="w-full bg-white">
      {/* Hero */}
      <section className="px-4 sm:px-6 lg:px-12 pt-14 pb-20 max-w-7xl mx-auto flex flex-col lg:flex-row items-center gap-12">
        <motion.div className="w-full lg:w-1/2" initial="hidden" animate="visible" transition={{ staggerChildren: 0.08 }}>
          <motion.p variants={fade} className="inline-flex items-center gap-2 px-3 py-1.5 bg-blue-50 text-blue-700 rounded-full text-sm font-semibold mb-5 border border-blue-100">
            <MapPin className="w-4 h-4" /> Pune District · {count ? `${count} hospitals` : 'hospital data from public sources'}
          </motion.p>
          <motion.h1 variants={fade} className="text-4xl sm:text-6xl font-extrabold text-slate-900 leading-tight mb-5">
            The nearest hospital <br className="hidden sm:block" />
            isn't always the <span className="text-blue-600">right one.</span>
          </motion.h1>
          <motion.p variants={fade} className="text-lg sm:text-xl text-slate-600 mb-8 max-w-xl leading-relaxed">
            ArogyaConnect tells you how urgently you need care, then finds the nearest hospital that has what your condition needs — a cath lab for a heart attack, a CT scanner for a stroke.
          </motion.p>
          <motion.div variants={fade} className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
            <Link to="/emergency" className="px-5 py-3.5 bg-red-600 hover:bg-red-700 text-white rounded-2xl font-bold flex items-center justify-center gap-2 text-base shadow-lg whitespace-nowrap">
              <Siren className="w-5 h-5" /> Emergency
            </Link>
            <Link to="/symptom-checker" className="px-5 py-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold flex items-center justify-center gap-2 text-base shadow-lg whitespace-nowrap">
              <Stethoscope className="w-5 h-5" /> Check symptoms
            </Link>
            <Link to="/hospitals" className="px-5 py-3.5 bg-white text-slate-800 border-2 border-slate-200 hover:border-slate-300 rounded-2xl font-bold flex items-center justify-center gap-2 text-base whitespace-nowrap">
              <MapPin className="w-5 h-5" /> Find hospitals
            </Link>
          </motion.div>
        </motion.div>
        <motion.div className="w-full lg:w-1/2 max-w-lg" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6 }}>
          <ExampleCard />
        </motion.div>
      </section>

      {/* How it works */}
      <section className="bg-slate-50 py-20 px-4 sm:px-6 lg:px-12 border-t border-slate-100">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl sm:text-4xl font-bold text-slate-900 mb-3 text-center">How it works</h2>
          <p className="text-slate-600 text-lg text-center mb-12 max-w-2xl mx-auto">Three steps, each designed to be safe and checkable.</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { n: 1, icon: ShieldCheck, color: 'bg-red-100 text-red-600', title: 'Safety rules first',
                text: 'Emergency warning signs — stroke, heart attack, heavy bleeding, and more — are caught by fixed rules based on NHS guidance, before any AI is involved.' },
              { n: 2, icon: Stethoscope, color: 'bg-blue-100 text-blue-600', title: 'Urgency, not a diagnosis',
                text: 'You get how urgently to seek care and which specialist to see, with advice from NHS and WHO sources. It never guesses a disease.' },
              { n: 3, icon: MapPin, color: 'bg-green-100 text-green-600', title: 'The right hospital',
                text: 'Hospitals are ranked by the facilities your condition needs, then distance and NABH accreditation — with the source of every fact shown.' },
            ].map((s, i) => (
              <motion.div key={s.n} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}
                className="bg-white p-7 rounded-3xl border border-slate-100 shadow-sm">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 ${s.color}`}><s.icon className="w-6 h-6" /></div>
                <div className="text-xs font-black text-slate-400 mb-1">STEP {s.n}</div>
                <h3 className="text-xl font-bold mb-2 text-slate-800">{s.title}</h3>
                <p className="text-slate-600 leading-relaxed">{s.text}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Data transparency */}
      <section className="py-20 px-4 sm:px-6 lg:px-12">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row gap-10 items-start">
          <div className="md:w-1/2">
            <Database className="w-10 h-10 text-blue-600 mb-4" />
            <h2 className="text-3xl font-bold text-slate-900 mb-3">Real data, honestly labelled</h2>
            <p className="text-slate-600 leading-relaxed">
              Hospital information comes from public government and open sources, matched across lists. Every facility is marked as confirmed by an official list, likely (inferred), or not listed. We don't show prices, wait times or ratings, because hospitals don't publish them reliably.
            </p>
          </div>
          <ul className="md:w-1/2 grid grid-cols-1 gap-2.5 w-full">
            {[
              ['OpenStreetMap', 'Hospital locations and tags'],
              ['CGHS', 'Empanelled hospitals and their specialties'],
              ['National Hospital Directory', 'data.gov.in'],
              ['NABH', 'Accreditation status'],
              ['PM-JAY', 'Ayushman Bharat empanelment'],
            ].map(([name, desc]) => (
              <li key={name} className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
                <div><div className="font-bold text-slate-800">{name}</div><div className="text-sm text-slate-500">{desc}</div></div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-blue-600 py-14 text-center text-white px-4">
        <h2 className="text-2xl sm:text-3xl font-bold mb-5">Not sure how urgent it is?</h2>
        <Link to="/symptom-checker" className="inline-flex items-center gap-2 bg-white text-blue-700 px-7 py-3.5 rounded-xl font-bold shadow-lg hover:scale-105 transition-transform">
          Check your symptoms <ArrowRight className="w-5 h-5" />
        </Link>
        <p className="text-blue-100 text-sm mt-5">ArogyaConnect gives guidance, not a diagnosis. In an emergency, call 108 or 112.</p>
      </section>
    </div>
  );
}
