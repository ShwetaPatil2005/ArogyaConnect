import { CheckCircle2, CircleHelp, CircleDot } from 'lucide-react';

export const API = 'http://127.0.0.1:3001/api';

// How sure we are that a hospital has a facility:
// confirmed (an official list says so) / likely (inferred) / not listed (no public data).
export const STATUS = {
  confirmed: { icon: CheckCircle2, cls: 'bg-green-50 text-green-800 border-green-200', iconCls: 'text-green-600', word: 'Confirmed' },
  likely: { icon: CircleDot, cls: 'bg-amber-50 text-amber-800 border-amber-200', iconCls: 'text-amber-500', word: 'Likely' },
  not_listed: { icon: CircleHelp, cls: 'bg-slate-50 text-slate-500 border-slate-200', iconCls: 'text-slate-400', word: 'Not listed' },
};

export const directionsUrl = (h) => `https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}`;

export const formatKm = (km) => (km == null ? '' : km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`);
