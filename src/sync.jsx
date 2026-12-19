import React, { useEffect, useState } from 'react';

/* Saving without signal.
   Firestore keeps every change on the phone and sends it when the signal comes back — but its "saved" answer only
   arrives after the server has it. Here a change counts as saved on this phone at once when offline (or after a few
   seconds on a weak signal), the bar shows how many are still waiting to upload, and a change the server refuses
   later is shown in red — never silently lost. */
let pending = 0;
let failed = [];
let online = typeof navigator === 'undefined' ? true : navigator.onLine;
const subs = new Set();
const emit = () => subs.forEach((f) => f({ pending, failed, online }));
if (typeof window !== 'undefined') {
  addEventListener('online', () => { online = true; emit(); });
  addEventListener('offline', () => { online = false; emit(); });
}

const LABEL = { visits: 'job', projects: 'site / order', diary: 'site diary', photos: 'photo', siteIssues: 'problem report', siteLog: 'reached / left site', tasks: 'ticket', attendance: 'attendance', activity: 'update', payments: 'payment', complaints: 'complaint' };

export function track(promise, col) {
  pending++; emit();
  let early = false;
  promise.then(() => { pending--; emit(); }, (e) => {
    pending--;
    if (early) failed = [...failed, { at: Date.now(), what: LABEL[col] || col, msg: e?.code === 'permission-denied' ? 'not allowed for this login' : (e?.message || String(e)) }].slice(-5);
    emit();
  });
  return new Promise((resolve, reject) => {
    promise.then(resolve, (e) => { if (!early) reject(e); });
    const go = () => { if (!early) { early = true; resolve(); } };
    if (!navigator.onLine) setTimeout(go, 50); // no signal: kept on the phone, will upload by itself
    else setTimeout(go, 6000); // very slow signal: don't keep the person waiting
  });
}

export function useSync() {
  const [s, setS] = useState({ pending, failed, online });
  useEffect(() => { subs.add(setS); return () => subs.delete(setS); }, []);
  return s;
}

export function SyncBar() {
  const { pending: n, failed: bad, online: on } = useSync();
  if (!bad.length && (on ? n === 0 : false)) return null;
  return (
    <div className={'sync-bar' + (bad.length ? ' bad' : on ? ' busy' : ' off')} role="status" aria-live="polite">
      {bad.length > 0 ? <>
        <span>{bad.length === 1 ? '1 change could not be saved' : `${bad.length} changes could not be saved`}: {bad.map((x) => `${x.what} (${x.msg})`).join('; ')}. Please do it again or tell the office.</span>
        <button className="link" onClick={() => { failed = []; emit(); }}>OK</button>
      </> : !on ? <span>No internet — {n ? `${n} change${n === 1 ? '' : 's'} saved on this phone, will upload when the signal is back` : 'your changes will be kept on this phone and uploaded later'}</span>
        : <span>Uploading {n} change{n === 1 ? '' : 's'}…</span>}
    </div>
  );
}
