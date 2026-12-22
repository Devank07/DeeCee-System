import { t } from './i18n';
import React, { useEffect, useState } from 'react';

/* Bigger text for anyone who finds the screen hard to read — remembered on this phone / computer */
const KEY = 'dc_text_size';
const SIZES = [['', 'Normal'], ['l', 'Large'], ['xl', 'Extra large']];
export const getTextSize = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export function applyTextSize(v = getTextSize()) {
  if (v) document.documentElement.dataset.text = v; else delete document.documentElement.dataset.text;
}
export function setTextSize(v, fromPrefs = false) {
  try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* ignore */ }
  applyTextSize(v);
  dispatchEvent(new CustomEvent('dc-text-size', { detail: { fromPrefs } }));
}
// every switch on screen shows the same choice
function useTextSize() {
  const [v, setV] = useState(getTextSize());
  useEffect(() => { const f = () => setV(getTextSize()); addEventListener('dc-text-size', f); return () => removeEventListener('dc-text-size', f); }, []);
  return v;
}

// Three "A" buttons: normal / large / extra large
export function TextSizeSwitch({ label = 'Text' }) {
  const v = useTextSize();
  return (
    <div className="ts-switch" role="group" aria-label="Text size">
      <span>{label}</span>
      {SIZES.map(([k, name]) => <button key={k || 'n'} type="button" className={v === k ? 'on' : ''} aria-pressed={v === k} title={name} aria-label={name} onClick={() => setTextSize(k)}>A</button>)}
    </div>
  );
}

// One button for the phone apps: each tap goes one size up, then back to normal
export function TextSizeButton({ className = 'btn ghost sm' }) {
  const v = useTextSize();
  const i = SIZES.findIndex(([k]) => k === v);
  const next = SIZES[(i + 1) % SIZES.length];
  return <button type="button" className={className} aria-label={t('Text size') + ': ' + t(SIZES[i][1]) + '. ' + t('Tap for') + ' ' + t(next[1])} title="Text size" onClick={() => setTextSize(next[0])}>A<span style={{ fontSize: '1.2em' }}>A</span></button>;
}
