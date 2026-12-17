/* Each person's own settings, saved on their login (users/{uid}.prefs) so they follow them to every phone and computer.
   textSize, startPage, alertSound, alertBar, waSign */
import { getTextSize, setTextSize } from './textSize';

let uid = null;
let prefs = {};
const subs = new Set();
const emit = () => subs.forEach((f) => f(prefs));

export const getPrefs = () => prefs;
export const pref = (k, dflt) => (prefs[k] === undefined ? dflt : prefs[k]);
export function onPrefs(f) { subs.add(f); return () => subs.delete(f); }

// called when the login (or its saved prefs) loads or changes
export function loadPrefs(user) {
  uid = user?.id || null;
  prefs = { ...(user?.prefs || {}) };
  // the saved text size wins on a new device
  if (prefs.textSize !== undefined && prefs.textSize !== getTextSize()) setTextSize(prefs.textSize, true);
  emit();
}

export async function savePrefs(patch) {
  prefs = { ...prefs, ...patch };
  emit();
  if (uid) { const { setQuiet } = await import('./data'); await setQuiet('users', uid, { prefs }); } // loaded late: data.js imports utils.js, which imports this file
}

// the text-size buttons anywhere also save to the login
addEventListener('dc-text-size', (e) => { if (uid && !e.detail?.fromPrefs && prefs.textSize !== getTextSize()) savePrefs({ textSize: getTextSize() }).catch(() => {}); });

// "— Rahul, DeeCee Elevators" added to the end of WhatsApp messages this person sends
export function withSign(text) {
  const s = String(prefs.waSign || '').trim();
  const t = String(text || '');
  if (!s || !t || t.trimEnd().endsWith(s)) return t;
  return t.trimEnd() + '\n\n' + s;
}

/* Each person's own wording for WhatsApp messages. {client} {ref} {amount} {lift} {invoice} {due} {me} {company} are filled in. */
export const WA_TEMPLATES = [
  { k: 'quote', label: 'Sending a quotation', vars: '{client} {ref} {lift} {amount} {me} {company}' },
  { k: 'followup', label: 'Quotation follow-up', vars: '{client} {ref} {lift} {me} {company}' },
  { k: 'payment', label: 'Payment reminder', vars: '{client} {invoice} {amount} {due} {me} {company}' },
];
export function waText(kind, vars, fallback) {
  const tpl = String(prefs.waTpl?.[kind] || '').trim();
  if (!tpl) return fallback;
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ''));
}
