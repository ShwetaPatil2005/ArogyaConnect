// Small shared pieces for showing hospital data honestly:
// confirmed (official list) / likely (inferred) / not listed (no public data).
import { ShieldCheck, Siren } from 'lucide-react';
import { STATUS } from '../lib/hospitalUtils';

export function CapabilityChip({ label, status, source }) {
  const s = STATUS[status] || STATUS.not_listed;
  const Icon = s.icon;
  const title = status === 'not_listed'
    ? `${label}: not listed in public data (this does not mean the hospital lacks it)`
    : `${label}: ${s.word.toLowerCase()} — source: ${source}`;
  return (
    <span title={title} className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border ${s.cls}`}>
      <Icon className={`w-3.5 h-3.5 ${s.iconCls}`} />
      {label}
    </span>
  );
}

export function HospitalBadges({ hospital }) {
  const badges = [];
  if (hospital.nabh?.accredited) {
    badges.push({ key: 'nabh', text: 'NABH accredited', cls: 'bg-emerald-600 text-white border-emerald-600', icon: ShieldCheck });
  } else if (hospital.nabh?.status) {
    badges.push({ key: 'nabh', text: `NABH: ${hospital.nabh.status}`, cls: 'bg-white text-emerald-700 border-emerald-200' });
  }
  for (const s of hospital.schemes || []) {
    badges.push({ key: s.scheme, text: s.scheme === 'PMJAY' ? 'PM-JAY' : s.scheme, cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' });
  }
  if (hospital.emergency_24x7) {
    badges.push({ key: 'er', text: '24x7 Emergency', cls: 'bg-red-50 text-red-700 border-red-200', icon: Siren });
  }
  if (!badges.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {badges.map((b) => (
        <span key={b.key} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${b.cls}`}>
          {b.icon && <b.icon className="w-3 h-3" />}
          {b.text}
        </span>
      ))}
    </div>
  );
}

export function StatusLegend() {
  return (
    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
      {Object.entries(STATUS).map(([k, s]) => (
        <span key={k} className="inline-flex items-center gap-1"><s.icon className={`w-3.5 h-3.5 ${s.iconCls}`} />
          {k === 'confirmed' ? 'Confirmed by an official list' : k === 'likely' ? 'Likely (inferred)' : 'Not listed in public data'}
        </span>
      ))}
    </div>
  );
}
