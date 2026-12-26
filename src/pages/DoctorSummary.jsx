import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Printer, Share2, ArrowLeft, FileText, Check } from 'lucide-react';
import { readLastTriage } from '../lib/triageStore';

// A one-page summary of the latest symptom check, for the patient to show a doctor.
// Built from what the patient typed and the triage result; it is not a diagnosis.

function Row({ label, children }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-1 sm:gap-4 py-3 border-b border-slate-100 last:border-0">
      <div className="text-xs font-bold uppercase tracking-wider text-slate-500 sm:pt-0.5">{label}</div>
      <div className="text-slate-800">{children}</div>
    </div>
  );
}

export default function DoctorSummary() {
  const [record] = useState(readLastTriage);
  const [shared, setShared] = useState(false);

  if (!record) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <h1 className="text-2xl font-bold text-slate-800 mb-2">No symptom check yet</h1>
        <p className="text-slate-500 mb-6">Run the Symptom Checker first, then come back here for a summary to show your doctor.</p>
        <Link to="/symptom-checker" className="px-5 py-3 bg-blue-600 text-white font-bold rounded-xl">Open Symptom Checker</Link>
      </div>
    );
  }

  const { input, result, at } = record;
  // Reasons already shown as warning signs are not repeated.
  const ruleLabels = new Set((result.matched_rules || []).map((r) => r.label));
  const reasons = (result.reasons || []).filter((r) => !ruleLabels.has(r));
  const when = new Date(at);
  const about = [
    input.age !== '' && input.age != null ? `${input.age} years` : null,
    input.sex ? input.sex.charAt(0).toUpperCase() + input.sex.slice(1) : null,
    input.pregnant ? 'Pregnant' : null,
  ].filter(Boolean).join(' · ') || 'Not given';

  const plainText = [
    'ArogyaConnect — symptom summary (not a diagnosis)',
    `Date: ${when.toLocaleString('en-IN')}`,
    `Patient: ${about}`,
    `Symptoms (in patient's words): ${input.symptoms}`,
    `Urgency suggested: ${result.urgency_label}`,
    result.matched_rules?.length ? `Warning signs detected: ${result.matched_rules.map((r) => r.label).join('; ')}` : null,
    reasons.length ? `Reasons: ${reasons.join('; ')}` : null,
    `Suggested specialty: ${result.specialty_label}`,
  ].filter(Boolean).join('\n');

  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: 'Symptom summary', text: plainText }); return; } catch { /* cancelled */ }
    }
    try { await navigator.clipboard.writeText(plainText); setShared(true); setTimeout(() => setShared(false), 2000); } catch { /* ignore */ }
  };

  return (
    <div className="bg-slate-50 min-h-screen py-6 px-4 print:bg-white print:p-0">
      <div className="max-w-3xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 print:hidden">
          <Link to="/symptom-checker" className="text-sm font-bold text-blue-700 flex items-center gap-1"><ArrowLeft className="w-4 h-4" /> Back to Symptom Checker</Link>
          <div className="flex gap-2">
            <button onClick={share} className="px-4 py-2.5 border border-slate-200 bg-white text-slate-700 font-bold rounded-xl flex items-center gap-2 hover:bg-slate-50">
              {shared ? <><Check className="w-4 h-4 text-green-600" /> Copied</> : <><Share2 className="w-4 h-4" /> Share</>}
            </button>
            <button onClick={() => window.print()} className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl flex items-center gap-2">
              <Printer className="w-4 h-4" /> Print / Save as PDF
            </button>
          </div>
        </div>

        <article className="bg-white rounded-3xl p-6 sm:p-10 border border-slate-100 shadow-sm print:shadow-none print:border-0 print:rounded-none">
          <header className="flex items-start justify-between gap-4 border-b-2 border-slate-800 pb-4 mb-2">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">Symptom summary for your doctor</h1>
              <p className="text-sm text-slate-500">Prepared by ArogyaConnect from the patient's own description</p>
            </div>
            <div className="text-right text-sm text-slate-600 shrink-0">
              <div className="font-bold">{when.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
              <div>{when.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
              {result.triage_id && <div className="text-xs text-slate-400">Ref #{result.triage_id}</div>}
            </div>
          </header>

          <Row label="Patient">{about}</Row>
          <Row label="Symptoms (patient's words)"><p className="whitespace-pre-wrap leading-relaxed">{input.symptoms}</p></Row>
          <Row label="Urgency suggested">
            <span className="font-bold">{result.urgency_label}</span>
            <span className="text-slate-600"> — {result.urgency_advice}</span>
          </Row>
          {result.matched_rules?.length > 0 && (
            <Row label="Warning signs detected">
              <ul className="list-disc list-inside">{result.matched_rules.map((r) => <li key={r.id}>{r.label}</li>)}</ul>
              <p className="text-xs text-slate-500 mt-1">Detected by fixed safety rules based on NHS guidance.</p>
            </Row>
          )}
          {reasons.length > 0 && (
            <Row label="Why">
              <ul className="list-disc list-inside">{reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </Row>
          )}
          <Row label="Suggested specialty">{result.specialty_label}</Row>
          {result.follow_up_questions?.length > 0 && (
            <Row label="Details still missing">
              <ul className="list-disc list-inside">{result.follow_up_questions.map((q, i) => <li key={i}>{q}</li>)}</ul>
            </Row>
          )}
          <Row label="Notes for the doctor">
            <div className="h-24 border border-dashed border-slate-300 rounded-lg" aria-label="Space for doctor's notes" />
          </Row>

          <footer className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-500 leading-relaxed">
            This summary records what the patient reported and the urgency suggested by ArogyaConnect's triage guidance.
            It is <strong>not a diagnosis</strong> and was not reviewed by a clinician.
          </footer>
        </article>
      </div>
    </div>
  );
}
