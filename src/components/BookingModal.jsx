import { useState } from 'react';
import { motion } from 'framer-motion';
import { Calendar, MapPin, X } from 'lucide-react';
import { API } from '../lib/hospitalUtils';

// Booking dialog shared by the Hospitals and Compare pages.
// Sends the hospital's database id, so the right branch is always booked.
export default function BookingModal({ hospital, defaultNotes = '', triageId = null, onClose }) {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [notes, setNotes] = useState(defaultNotes);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const today = new Date().toISOString().split('T')[0];

  const confirm = async () => {
    setError('');
    if (!date || !time) { setError('Please choose a date and time.'); return; }
    const when = new Date(`${date}T${time}`);
    if (when < new Date()) { setError('Please choose a time in the future.'); return; }

    setSubmitting(true);
    try {
      const token = localStorage.getItem('arogya_auth_token');
      const res = await fetch(`${API}/appointments/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          hospital_id: hospital.id,
          hospital: { name: hospital.name, location: hospital.address || 'Pune' },
          appointment_date: when.toISOString(),
          notes: notes || 'Routine checkup',
          triage_log_id: triageId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Booking failed');
      setSuccess(true);
      setTimeout(onClose, 2500);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white rounded-[2rem] p-6 sm:p-8 max-w-md w-full shadow-2xl relative z-10"
      >
        {!success ? (
          <>
            <div className="flex items-start justify-between mb-5">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center">
                  <Calendar className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-slate-800">Request a visit</h2>
                  <p className="text-slate-500 text-sm font-medium">The hospital is not contacted automatically</p>
                </div>
              </div>
              <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg" aria-label="Close"><X className="w-5 h-5" /></button>
            </div>

            <div className="bg-slate-50 rounded-xl p-4 mb-5 border border-slate-100">
              <h3 className="font-bold text-slate-800 mb-1">{hospital.name}</h3>
              {hospital.address && <p className="text-sm text-slate-500 flex items-start gap-1"><MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {hospital.address}</p>}
              {hospital.phone && <p className="text-sm text-slate-600 mt-1">Call to confirm: <a className="font-bold text-blue-700" href={`tel:${hospital.phone}`}>{hospital.phone}</a></p>}
            </div>

            <div className="space-y-4 mb-6">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="appt-date" className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Date</label>
                  <input id="appt-date" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-3 bg-white rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
                <div>
                  <label htmlFor="appt-time" className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Time</label>
                  <input id="appt-time" type="time" value={time} onChange={(e) => setTime(e.target.value)}
                    className="w-full px-3 py-3 bg-white rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
              </div>
              <div>
                <label htmlFor="appt-notes" className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Reason for visit</label>
                <textarea id="appt-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Briefly describe your symptoms..."
                  className="w-full px-3 py-3 bg-white rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 outline-none resize-none h-20" />
              </div>
              {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
            </div>

            <div className="flex gap-3">
              <button onClick={onClose} className="flex-1 py-3.5 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200">Cancel</button>
              <button onClick={confirm} disabled={submitting}
                className="flex-1 py-3.5 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 disabled:bg-slate-300">
                {submitting ? 'Booking...' : 'Confirm'}
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center text-center py-6">
            <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-5">
              <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" /></svg>
            </div>
            <h2 className="text-2xl font-extrabold text-slate-800 mb-2">Request saved</h2>
            <p className="text-slate-600">Your visit to <strong>{hospital.name}</strong> is on your Dashboard, and a confirmation email is on its way.</p>
          </div>
        )}
      </motion.div>
    </div>
  );
}
