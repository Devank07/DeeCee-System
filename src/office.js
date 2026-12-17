// Offices (Agra, Jaipur…): every enquiry/order and what hangs off it carries `office`.
// Records without one belong to the first office in Settings (that is where everything started).
// One "office view" for the whole app — All, or one office — chosen at the top of the screen.
import { useSyncExternalStore } from 'react';

const state = { view: 'all', first: '', names: [] };
const subs = new Set();
const emit = () => subs.forEach((f) => f());
const key = (uid) => 'dc_office_view_' + (uid || '');

export function setOfficeList(names) {
  const same = names.join('|') === state.names.join('|');
  if (same) return;
  state.names = names; state.first = names[0] || '';
  if (state.view !== 'all' && !names.includes(state.view)) state.view = 'all';
  emit();
}
// starting view for this login: what they chose last time, else their own office (owner: all)
export function initOfficeView(uid, own, admin, preferred, lock) {
  state.lock = lock && state.names.includes(lock) ? lock : null;
  if (state.lock) { state.uid = uid; if (state.view !== state.lock) { state.view = state.lock; emit(); } return; }
  let saved = null; try { saved = localStorage.getItem(key(uid)); } catch { /* ignore */ }
  if (!saved && preferred) saved = preferred; // chosen in My settings on another device
  const v = saved && (saved === 'all' || state.names.includes(saved)) ? saved : !admin && own && state.names.includes(own) ? own : 'all';
  if (v !== state.view) { state.view = v; emit(); }
  state.uid = uid;
}
export function setOfficeView(v) {
  if (state.lock) return; // this person is limited to one office
  state.view = v;
  try { localStorage.setItem(key(state.uid), v); } catch { /* ignore */ }
  emit();
}
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
const snap = () => state.view + '|' + state.names.join(',');
export function useOfficeView() {
  useSyncExternalStore(subscribe, snap);
  return { view: state.view, names: state.names, first: state.first, multi: state.names.length > 1, locked: !!state.lock };
}
export const officeOf = (r) => (r && r.office) || state.first;
export const inOfficeView = (r) => state.view === 'all' || state.names.length < 2 || officeOf(r) === state.view;
export const currentOfficeView = () => state.view;
export const firstOfficeName = () => state.first;
