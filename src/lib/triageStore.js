// The latest symptom check, kept for this browser tab only (sessionStorage):
// used by the Doctor Summary page and to link a booking to its symptom check.
const KEY = 'arogya_last_triage';

export function saveLastTriage(input, result) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ input, result, at: new Date().toISOString() }));
  } catch { /* storage unavailable */ }
}

export function readLastTriage() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}
