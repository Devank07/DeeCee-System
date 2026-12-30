import { t } from './i18n';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { withSign } from './prefs';
import { useOfficeView, inOfficeView, setOfficeView, firstOfficeName } from './office';
import { Icon } from './icons';
import { subscribe, subscribeDoc, addDoc, deleteDoc, updateDoc, me, uploadFile, fetchFileBlob, deleteFile, MAX_FILE_MB } from './data';
import { calcTotals, compressImage, downloadFile, toCSV, inr, fmtDate, amountInWords, num, fmtDateTime, waLink, titled, pct, quoteClientNo } from './utils';
import { stateCode } from './constants';
import { COMPANY_DEFAULTS } from './proposal';
import logoUrl from './assets/logo.png';
import { createPortal } from 'react-dom';
export { logoUrl };
import { steps as pipelineSteps } from './workflow';

/* ---------- routing (hash based) ---------- */
export function useRoute() {
  const parse = () => (location.hash.replace(/^#\/?/, '') || '').split('/');
  const [r, setR] = useState(parse);
  useEffect(() => { const f = () => setR(parse()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}
export const go = (path) => { location.hash = '#/' + path; };
// change the address without adding a Back step (used to keep a client tab under the right menu item)
export const goReplace = (path) => { history.replaceState(null, '', '#/' + path); dispatchEvent(new HashChangeEvent('hashchange')); };

/* ---------- scope: technicians only see their own team's records ---------- */
export const Scope = createContext({ teamId: null });
export const useScope = () => useContext(Scope);
const scoped = (filters, teamId) => (teamId ? [...filters, ['teamId', '==', teamId]] : filters);

/* ---------- data hooks ---------- */
/* Shared live lists: every screen asking for the same list uses one listener, and the list stays in memory
   for a few minutes after the last screen closes — going back to a page is instant and costs no new reads. */
const LINGER = 4 * 60 * 1000;
const EMPTY = [];
const live = new Map();
// lists still loading for the first time — screens show grey placeholders instead of "Nothing here yet"
const loadSubs = new Set();
let pingT = null;
const ping = () => { clearTimeout(pingT); pingT = setTimeout(() => loadSubs.forEach((f) => f()), 30); };
const anyWaiting = () => { for (const e of live.values()) if (e.data === undefined && e.cbs.size) return true; return false; };
export function useLoading() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((x) => x + 1); loadSubs.add(f); return () => { loadSubs.delete(f); }; }, []);
  return anyWaiting();
}
function share(key, start, cb) {
  let e = live.get(key);
  if (!e) {
    e = { data: undefined, cbs: new Set(), unsub: null, timer: null, start };
    live.set(key, e);
    e.unsub = start((data) => { const first = e.data === undefined; e.data = data; e.cbs.forEach((f) => f(data)); if (first) ping(); });
    ping();
  }
  clearTimeout(e.timer);
  e.cbs.add(cb);
  if (e.data !== undefined) cb(e.data);
  return () => {
    e.cbs.delete(cb);
    if (!e.cbs.size) e.timer = setTimeout(() => { if (!e.cbs.size) { e.unsub?.(); live.delete(key); } }, LINGER);
  };
}
// On sign-in / sign-out: forget everything read as the previous user, and re-read what is on screen
// with the new login (screens that were already open keep listening — e.g. the app's company settings)
export const dropLiveCache = () => {
  live.forEach((e, key) => {
    e.unsub?.(); clearTimeout(e.timer);
    if (!e.cbs.size) { live.delete(key); return; }
    e.data = undefined;
    e.unsub = e.start((data) => { e.data = data; e.cbs.forEach((f) => f(data)); });
  });
};
/* Agra / Jaipur tabs on a list page — the same choice as the office switch at the top */
export function OfficeTabs({ rows }) {
  const { view, names, multi, locked } = useOfficeView();
  if (!multi || locked) return null;
  const n = (name) => rows.filter((r) => (r.office || names[0]) === name).length;
  return (
    <div className="office-tabs">
      {[['all', 'All offices', rows.length], ...names.map((x) => [x, x, n(x)])].map(([k, label, c]) => <button key={k} className={'otab' + (view === k ? ' on' : '')} onClick={() => setOfficeView(k)}>{label} <span>{c}</span></button>)}
    </div>
  );
}
export const officeColumn = (multi) => (multi ? [{ key: 'office', label: 'Office', value: (r) => r.office || firstOfficeName(), mobile: 'hide' }] : []);
export function useCol(col, filters = [], enabled = true, opts) {
  const { withReversed, office, ...rest } = opts || {};
  const ov = useOfficeView(); // lists marked { office: true } follow the office chosen at the top
  const qopts = Object.keys(rest).length ? rest : null;
  const key = 'c|' + col + '|' + JSON.stringify([filters, qopts]);
  const [state, setState] = useState(() => ({ key, rows: enabled ? live.get(key)?.data ?? null : [] }));
  useEffect(() => {
    if (!enabled) { setState({ key, rows: [] }); return; }
    const [f, o] = JSON.parse(key.slice(key.indexOf('|', 2) + 1));
    return share(key, (cb) => subscribe(col, f, cb, o || undefined), (rows) => setState({ key, rows }));
  }, [key, enabled]);
  // until the new list arrives, show what is already in memory for this exact list (not the previous filter's)
  const rows = state.key === key ? state.rows : enabled ? live.get(key)?.data ?? null : [];
  // Reversed (revoked) payments stay on record but never count in any total, unless a list asks for them
  if (!rows) return EMPTY; // same empty list every render while loading, so screens don't re-run their effects
  let out = rows;
  if (col === 'payments' && !withReversed) out = out.filter((r) => r.status !== 'Reversed');
  if (office && ov.multi && ov.view !== 'all') out = out.filter(inOfficeView);
  return out;
}
export function useDoc(col, id) {
  const key = 'd|' + col + '|' + id;
  const [state, setState] = useState(() => ({ key, doc: id ? live.get(key)?.data : null }));
  useEffect(() => { if (!id) { setState({ key, doc: null }); return; } return share(key, (cb) => subscribeDoc(col, id, cb), (doc) => setState({ key, doc })); }, [key]);
  return state.key === key ? state.doc : id ? live.get(key)?.data : null;
}
export function useSettings() {
  const d = useDoc('settings', 'company');
  const out = { ...COMPANY_DEFAULTS };
  Object.entries(d || {}).forEach(([k, v]) => { if (v !== '' && v != null) out[k] = v; });
  return out;
}

/* ---------- toast ---------- */
let toastFn = () => {};
export const toast = (msg, tone = 'ok') => toastFn(typeof msg === 'string' ? t(msg) : msg, tone);
export function Toaster() {
  const [t, setT] = useState(null);
  useEffect(() => { toastFn = (msg, tone) => { setT({ msg, tone, k: Date.now() }); }; }, []);
  useEffect(() => { if (!t) return; const h = setTimeout(() => setT(null), 3400); return () => clearTimeout(h); }, [t]);
  return <div className="toast-live" role="status" aria-live="polite">{t ? <div className={'toast ' + t.tone} key={t.k}>{t.msg}</div> : null}</div>;
}
export async function act(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; } catch (e) { console.error(e); toast(friendlyError(e), 'err'); throw e; }
}
function friendlyError(e) {
  const c = e?.code || '';
  if (c.includes('permission-denied')) return 'You don\'t have permission to do this. Ask the Admin if you need access.';
  if (c.includes('unavailable')) return 'No internet connection — the change will sync when you are back online.';
  return e?.message || 'Something went wrong';
}

/* ---------- forms ---------- */
export function useForm(initial) {
  const [f, setF] = useState(initial);
  const bind = (k, type) => ({
    value: f[k] ?? '',
    onChange: (e) => setF((p) => ({ ...p, [k]: type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value })),
  });
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  return { f, setF, bind, set };
}
export const Field = ({ label, children, hint, span }) => (
  <label className={'field' + (span ? ' span' + span : '')}>
    <span className="field-label">{label}</span>
    {children}
    {hint && <span className="hint">{hint}</span>}
  </label>
);
export const Select = ({ options, placeholder, ...p }) => (
  <select {...p}>
    {placeholder !== false && <option value="">{placeholder || '— Select —'}</option>}
    {options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
  </select>
);

/* ---------- layout bits ---------- */
export const PageHeader = ({ title, sub, actions }) => (
  <div className="page-head">
    <div><h1>{title}</h1>{sub && <div className="muted sub">{sub}</div>}</div>
    {actions && <div className="row gap wrap actions">{actions}</div>}
  </div>
);
export const Card = ({ title, actions, children, className = '', pad = true, id }) => (
  <section className={'card ' + className} id={id}>
    {(title || actions) && <div className="card-head"><h2 className="card-title">{title}</h2><div className="row gap wrap">{actions}</div></div>}
    <div className={pad ? 'card-body' : ''}>{children}</div>
  </section>
);
export const Stat = ({ label, value, sub, tone = '', onClick }) => (
  <button className={'stat ' + tone} onClick={onClick} disabled={!onClick}>
    <span className="stat-label">{label}</span>
    <span className="stat-value">{value}</span>
    {sub && <span className="stat-sub">{sub}</span>}
  </button>
);
export const Empty = ({ children = 'Nothing here yet', icon, title, action }) => (
  <div className={'empty' + (icon || title || action ? ' empty-rich' : '')}>
    {icon && <div className="empty-ico" aria-hidden="true">{typeof icon === 'string' && /^[a-z]+$/.test(icon) ? <Icon k={icon} size={24} /> : icon}</div>}
    {title && <b className="empty-title">{title}</b>}
    <div>{children}</div>
    {action && <div className="empty-act">{action}</div>}
  </div>
);
export const Note = ({ tone = 'amber', children }) => <div className={'note ' + tone}>{children}</div>;

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs">
      {tabs.map((t) => {
        const k = typeof t === 'string' ? t : t.key;
        const l = typeof t === 'string' ? t : t.label;
        return <button key={k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{l}</button>;
      })}
    </div>
  );
}

// One colour per meaning, used everywhere: green = done/good, amber = in progress/waiting, red = problem, blue = new/not started
const TONES = {
  green: ['Paid', 'Won', 'Accepted', 'Active', 'Done', 'Resolved', 'Closed', 'Received', 'Delivered', 'Completed', 'P', 'Present', 'Ready', 'Approved', 'Issued', 'Dispatched', 'Order', 'Handed over', 'Site ready', 'Confirmed'],
  amber: ['Part paid', 'Partly Paid', 'Invoiced', 'Sent', 'Quoted', 'Negotiation', 'Site Visit', 'Assigned', 'In Progress', 'In progress', 'Ordered', 'Scheduled', 'On Hold', 'High', 'Expiring', 'L', 'Leave', 'H', 'Procuring', 'Ready to dispatch', 'Not ready', 'Enquiry', 'Requested', 'Pending', 'Awaiting', 'Due soon', 'Half day'],
  red: ['Overdue', 'Lost', 'Rejected', 'Open', 'Expired', 'Critical (Trapped / Stuck)', 'Critical', 'Cancelled', 'Unpaid', 'A', 'Absent', 'Low stock', 'Disabled', 'Reversed', 'Delayed', 'Price to enter'],
  blue: ['New', 'Draft', 'Contacted', 'Normal', 'Due later', 'Not checked', 'Not started', 'Follow-up'],
};
export function Badge({ children, tone }) {
  const t = tone || Object.keys(TONES).find((k) => TONES[k].includes(children)) || 'grey';
  return <span className={'badge ' + t}>{children}</span>;
}

/* ---------- modal ---------- */
let modalSeq = 0;
export function Modal({ title, onClose, children, footer, wide }) {
  const box = useRef(null);
  const [hid] = useState(() => 'mh' + ++modalSeq);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const [before] = useState(() => document.activeElement); // where the user was before this window opened
  useEffect(() => {
    // Escape closes only the top-most window (a form opened over another one)
    const k = (e) => { if (e.key !== 'Escape') return; const all = document.querySelectorAll('.modal'); if (all[all.length - 1] === box.current) closeRef.current(); };
    addEventListener('keydown', k);
    document.body.classList.add('noscroll');
    // keyboard and screen-reader users land inside the window, and go back where they were after
    const el = box.current;
    if (el && !el.contains(document.activeElement)) {
      const first = el.querySelector('.modal-body input:not([type=hidden]):not([disabled]), .modal-body select, .modal-body textarea');
      (first && matchMedia('(hover: hover)').matches ? first : el).focus({ preventScroll: true });
    }
    return () => {
      removeEventListener('keydown', k);
      if (!document.querySelector('.modal')) document.body.classList.remove('noscroll');
      if (before && before.focus && document.contains(before)) before.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-labelledby={hid} tabIndex={-1} ref={box}>
        <div className="modal-head"><h2 id={hid}>{title}</h2><button className="icon-btn" onClick={onClose} aria-label={t('Close')}>✕</button></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------- data table with search + CSV ---------- */
// on phones each row becomes a card: column.mobile = 'title' (card heading), 'sub' (under the heading), 'hide'
const mClass = (c) => { const m = c.mobile || (c.key === 'clientNo' ? 'cno' : ''); return m ? ' m-' + m : ''; };
const rowPhone = (r) => r.phone || r.contactPhone || r.clientPhone || '';
export function DataTable({ columns, rows, onRow, csvName, searchable = true, empty, toolbar, initialSort, phoneOf = rowPhone, waText }) {
  const [q, setQ] = useState('');
  const loading = useLoading();
  // the sort you pick is remembered for this list, so it opens the same way next time
  const sortStore = csvName ? 'dc_sort_' + csvName : null;
  const [sort, setSortState] = useState(() => {
    try { const v = sortStore && JSON.parse(localStorage.getItem(sortStore) || 'null'); if (v && columns.some((c) => c.key === v.key)) return v; } catch { /* ignore */ }
    return initialSort || null;
  });
  const setSort = (fn) => setSortState((s) => { const v = typeof fn === 'function' ? fn(s) : fn; try { if (sortStore) localStorage.setItem(sortStore, JSON.stringify(v)); } catch { /* ignore */ } return v; });
  const filtered = useMemo(() => {
    let r = rows;
    if (q) {
      const s = q.toLowerCase();
      r = r.filter((row) => [row.phone, row.contactPhone, row.clientPhone].some((x) => x && String(x).toLowerCase().includes(s)) || columns.some((c) => String(c.csv ? c.csv(row) : c.value ? c.value(row) : row[c.key] ?? '').toLowerCase().includes(s)));
    }
    if (sort) {
      const c = columns.find((x) => x.key === sort.key);
      const get = (row) => (c?.sortValue ? c.sortValue(row) : c?.csv ? c.csv(row) : row[sort.key]);
      r = [...r].sort((a, b) => { const x = get(a) ?? '', y = get(b) ?? ''; return (x > y ? 1 : x < y ? -1 : 0) * (sort.desc ? -1 : 1); });
    }
    return r;
  }, [rows, q, sort, columns]);
  return (
    <div className="table-wrap">
      {(searchable || csvName || toolbar) && (
        <div className="table-tools">
          {searchable && <input className="search" type="search" placeholder="Search…" aria-label="Search this list" value={q} onChange={(e) => setQ(e.target.value)} />}
          {q && <span className="muted small tl-count">{filtered.length} found</span>}
          <div className="row gap">{toolbar}{csvName && <button className="btn ghost sm" title="Download this list for Excel" aria-label="Export CSV — download this list for Excel" onClick={() => downloadFile(csvName + '.csv', toCSV(filtered, columns.filter((c) => !c.noExport)), 'text/csv')}><span className="tl-long">Export CSV</span><span className="tl-short" aria-hidden="true">CSV ⤓</span></button>}</div>
        </div>
      )}
      {filtered.length === 0 && !q && loading ? <Skeleton rows={5} /> : filtered.length === 0 ? (q ? <Empty>No matches for “{q}”. <button className="link" onClick={() => setQ('')}>Clear search</button></Empty> : empty && typeof empty === 'object' && !React.isValidElement(empty) ? <Empty {...empty} /> : <Empty>{empty || 'Nothing here yet'}</Empty>) : (
        <div className="table-scroll">
          <table>
            <thead><tr>{columns.map((c) => (
              <th key={c.key || c.label} className={c.align || ''} onClick={() => c.key && setSort((s) => ({ key: c.key, desc: s?.key === c.key ? !s.desc : false }))}>
                {c.label}{sort?.key === c.key ? (sort.desc ? ' ↓' : ' ↑') : ''}
              </th>))}</tr></thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.id} onClick={onRow ? () => onRow(row) : undefined} className={onRow ? 'clickable' : ''} tabIndex={onRow ? 0 : undefined} onKeyDown={onRow ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRow(row); } : undefined}>
                  {columns.map((c) => <td key={c.key || c.label} className={(c.align || '') + mClass(c)} data-label={c.label}>{c.render ? c.render(row) : c.value ? c.value(row) : row[c.key] ?? '—'}</td>)}
                  {phoneOf && phoneOf(row) ? (
                    <td className="m-only m-actions" data-label="" onClick={(e) => e.stopPropagation()}>
                      <a className="btn ghost sm" href={'tel:' + phoneOf(row)}><Icon k="phone" size={14} /> Call</a>
                      <a className="btn ghost sm m-wa" href={waLink(phoneOf(row), waText ? waText(row) : '')} target="_blank" rel="noreferrer"><WaIcon /> WhatsApp</a>
                      {onRow && <span className="m-open">Open ›</span>}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ---------- order pipeline ---------- */
export function Pipeline({ p, compact }) {
  const list = pipelineSteps(p);
  const ref = useRef(null);
  const cur = list.findIndex((s) => !s.done);
  useEffect(() => {
    const ol = ref.current;
    const li = ol?.children[cur];
    if (ol && li && !compact) ol.scrollLeft = Math.max(0, li.offsetLeft - ol.clientWidth / 2 + li.clientWidth / 2);
  }, [cur, compact]);
  const [all, setAll] = useState(false);
  const done = list.filter((x) => x.done).length;
  const now = list[cur];
  const ol = (
    <ol ref={ref} className={'pipeline' + (compact ? ' compact' : '')}>
      {list.map((s, i) => (
        <li key={s.key} className={s.done ? 'done' : s.open ? 'open' : 'wait'}>
          <span className="dot">{s.done ? '✓' : i + 1}</span>
          <span className="pl-text">
            <span className="lbl">{s.label}</span>
            <span className="team">{s.team}</span>
            <span className="det">{s.done ? (s.detail || (s.at ? fmtDate(s.at) : 'Done')) : s.open ? (s.detail || 'Action needed') : s.waiting || s.detail}</span>
          </span>
        </li>
      ))}
    </ol>
  );
  if (compact) return ol;
  // phone: the step the order is at, large, with a bar — tap to see every step
  return (
    <div className={'pipe-wrap' + (all ? ' all' : '')}>
      <button type="button" className="pipe-sum" aria-expanded={all} onClick={() => setAll(!all)}>
        {now ? <>
          <span className="pipe-step">Step {cur + 1} of {list.length}</span>
          <b>{now.label}</b>
          <span className="pipe-det">{now.team}{(now.open ? now.detail || 'Action needed' : now.waiting || now.detail) ? ' · ' + (now.open ? now.detail || 'Action needed' : now.waiting || now.detail) : ''}</span>
        </> : <><span className="pipe-step">All {list.length} steps</span><b>Completed</b></>}
        <span className="pipe-bar" aria-hidden="true"><i style={{ width: (done / Math.max(1, list.length)) * 100 + '%' }} /></span>
        <span className="pipe-toggle">{all ? 'Hide steps ▴' : 'All steps ▾'}</span>
      </button>
      {ol}
    </div>
  );
}
export function MiniPipeline({ p }) {
  return <span className="mini-pipe" aria-label="Progress">{pipelineSteps(p).map((s) => <i key={s.key} className={s.done ? 'd' : s.open ? 'o' : ''} title={`${s.label}: ${s.done ? 'done' : s.open ? 'action needed' : s.waiting || ''}`} />)}</span>;
}
export const ProgressBar = ({ value, tone }) => <div className="progress"><div className={tone || ''} style={{ width: Math.min(100, Math.max(0, value)) + '%' }} /></div>;

/* ---------- line items editor ---------- */
/* Type the GST amount in rupees — the GST % is worked out from it (e.g. ₹41,571 on ₹8,31,429 → 5%) */
/* Order value = amount without GST + GST. Type the GST as % or ₹ (exact), or type the total and the amount is worked back */
export function OrderAmount({ value, onChange }) {
  const { base, gst } = value; // base ₹ without GST, gst ₹
  // the GST % is kept as its own number while typing — never worked back from rounded amounts (that turned 6.3% into 3.09%)
  const [rate, setRate] = useState(() => (base > 0 ? (gst / base) * 100 : 18));
  const [rateT, setRateT] = useState(null);
  const set = (b, g) => onChange({ base: Math.max(0, Math.round(Number(b) || 0)), gst: Math.max(0, Math.round(Number(g) || 0)) });
  const shownRate = +rate.toFixed(2);
  return (
    <div className="order-amount">
      <Field label="Amount without GST (₹) *"><input type="number" inputMode="numeric" value={base || ''} placeholder="e.g. 1000000"
        onChange={(e) => { const b = Number(e.target.value) || 0; set(b, (b * rate) / 100); }} /></Field>
      <Field label="GST %"><input type="number" step="any" inputMode="decimal" value={rateT ?? shownRate} onFocus={() => setRateT(String(shownRate))} onBlur={() => setRateT(null)}
        onChange={(e) => { setRateT(e.target.value); const r = Number(e.target.value) || 0; setRate(r); set(base, (base * r) / 100); }} /></Field>
      <Field label="GST (₹)" hint="Type the exact GST amount if you have it"><input type="number" inputMode="numeric" value={gst || ''} placeholder="0"
        onChange={(e) => { const g = Number(e.target.value) || 0; if (base > 0) setRate((g / base) * 100); set(base, g); }} /></Field>
      <div className="oa-total"><span className="muted small">Order value incl. GST</span><b>{inr(base + gst)}</b></div>
    </div>
  );
}
export function GstAmount({ taxable, gst, onRate }) {
  const [typing, setTyping] = useState(null);
  const shown = typing ?? String(Math.round(gst || 0));
  return <input type="number" className="r mini" value={shown} title="Type the GST amount — the % is worked out (to 2 decimals)"
    onFocus={() => setTyping(String(Math.round(gst || 0)))} onBlur={() => setTyping(null)}
    onChange={(e) => { setTyping(e.target.value); const a = Number(e.target.value); if (taxable > 0 && a >= 0) onRate(String(+((a / taxable) * 100).toFixed(6))); }} />;
}
export function LineItems({ items, onChange, gstRate, discount, onGst, onDiscount, catalog, hsn = true, defaultHsn = '', lockRates = false }) {
  const upd = (i, k, v) => onChange(items.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
  const t = calcTotals(items, gstRate, discount);
  return (
    <div className="lines">
      <div className="table-scroll">
        <table className="lines-table">
          <thead><tr><th>Description</th>{hsn && <th style={{ width: 90 }}>HSN/SAC</th>}<th className="r" style={{ width: 70 }}>Qty</th><th className="r" style={{ width: 120 }}>Rate (₹)</th><th className="r" style={{ width: 110 }}>Amount</th><th style={{ width: 36 }} /></tr></thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i}>
                <td>
                  <input list={catalog ? 'catalog-list' : undefined} value={it.desc ?? it.name ?? ''} placeholder="Item / service description"
                    onChange={(e) => {
                      const c = catalog?.find((x) => x.name === e.target.value);
                      onChange(items.map((x, j) => (j === i ? { ...x, desc: e.target.value, name: e.target.value, ...(c ? { itemId: c.id, rate: x.rate || c.rate } : {}) } : x)));
                    }} />
                </td>
                {hsn && <td data-l="HSN/SAC"><input value={it.hsn || ''} onChange={(e) => upd(i, 'hsn', e.target.value)} placeholder="HSN / SAC code" /></td>}
                <td data-l="Qty"><input type="number" inputMode="decimal" className="r" value={it.qty} onChange={(e) => upd(i, 'qty', e.target.value)} /></td>
                <td data-l="Rate (₹)"><input type="number" inputMode="decimal" className={'r' + (!num(it.rate) && !lockRates ? ' need' : '')} value={it.rate} readOnly={lockRates} title={lockRates ? 'Prices are set by the owner' : undefined} onChange={(e) => upd(i, 'rate', e.target.value)} /></td>
                <td className="r li-amt" data-l="Amount">{inr(num(it.qty) * num(it.rate))}</td>
                <td className="li-x"><button className="icon-btn" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Remove line">✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {catalog && <datalist id="catalog-list">{catalog.map((c) => <option key={c.id} value={c.name} />)}</datalist>}
      <div className="lines-foot">
        <button className="btn ghost sm" onClick={() => onChange([...items, { desc: '', hsn: defaultHsn, qty: 1, rate: 0 }])}>+ Add line</button>
        <div className="totals">
          <div><span>Subtotal</span><b>{inr(t.subtotal)}</b></div>
          {onDiscount && <div><span>Discount (₹)</span><input type="number" className="r mini" value={discount} onChange={(e) => onDiscount(e.target.value)} /></div>}
          {onGst && <div><span>GST %</span><input type="number" step="any" className="r mini" value={gstRate} onChange={(e) => onGst(e.target.value)} /></div>}
          {onGst ? <div><span>GST (₹)</span><GstAmount taxable={t.taxable} gst={t.gst} onRate={onGst} /></div> : <div><span>GST</span><b>{inr(t.gst)}</b></div>}
          <div className="grand"><span>Total</span><b>{inr(t.total)}</b></div>
        </div>
      </div>
    </div>
  );
}

/* ---------- photos (compressed, stored in Firestore) ---------- */
export function PhotoUploader({ refId, clientId = null, projectId = null, teamId = null, visibleToClient = true, label, onAdded }) {
  const [busy, setBusy] = useState(false);
  const onFiles = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    setBusy(true);
    try {
      for (const f of files.slice(0, 8)) {
        const data = await compressImage(f);
        await addDoc('photos', { refId, clientId, projectId, teamId, visibleToClient, data, at: Date.now(), byName: me()?.name || '' }, 'Photo');
      }
      toast(files.length > 1 ? 'Photos added' : 'Photo added');
      onAdded?.(files.length);
    } catch (err) { toast('Could not add photo: ' + friendlyError(err), 'err'); }
    setBusy(false);
  };
  return (
    <label className="btn ghost sm file-btn">
      {busy ? t('Uploading…') : label || '+ ' + t('Add photos')}
      <input type="file" accept="image/*" multiple hidden onChange={onFiles} />
    </label>
  );
}
/* Full-screen photo viewer (photos are stored inside the record, so they can't be opened in a new tab) */
export function PhotoViewer({ photos, start = 0, caption, onClose }) {
  const [i, setI] = useState(start);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') setI((x) => Math.min(photos.length - 1, x + 1)); if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1)); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [photos.length]);
  const save = (e) => { e.stopPropagation(); const a = document.createElement('a'); a.href = photos[i]; a.download = `${(caption || 'photo').replace(/[\\/:*?"<>|]+/g, ' ')} ${i + 1}.jpg`; document.body.appendChild(a); a.click(); a.remove(); };
  return createPortal(
    <div className="lightbox" onClick={onClose}>
      <img src={photos[i]} alt="" onClick={(e) => e.stopPropagation()} />
      <div className="lb-bar" onClick={(e) => e.stopPropagation()}>
        {photos.length > 1 && <button className="btn ghost sm" disabled={i === 0} onClick={() => setI(i - 1)}>‹ Prev</button>}
        <span>{caption ? caption + ' · ' : ''}{photos.length > 1 ? `${i + 1} of ${photos.length}` : ''}</span>
        {photos.length > 1 && <button className="btn ghost sm" disabled={i === photos.length - 1} onClick={() => setI(i + 1)}>Next ›</button>}
        <button className="btn ghost sm" onClick={save}>Download</button>
        <button className="btn ghost sm" onClick={onClose}>Close</button>
      </div>
    </div>, document.body);
}

export function PhotoGrid({ refId, canDelete, canToggleClient }) {
  const { teamId } = useScope();
  const photos = useCol('photos', scoped([['refId', '==', refId]], teamId), !!refId);
  const [open, setOpen] = useState(null);
  if (!photos.length) return <p className="muted small">{t('No photos yet')}</p>;
  return (
    <>
      <div className="photo-grid">
        {[...photos].sort((a, b) => b.at - a.at).map((p) => (
          <div key={p.id} className="photo">
            <img src={p.data} alt="Site photo" onClick={() => setOpen(p)} />
            {canToggleClient && <button className={'photo-eye' + (p.visibleToClient ? ' on' : '')} title={p.visibleToClient ? 'Client can see this — tap to hide' : 'Hidden from client — tap to show'} onClick={() => updateDoc('photos', p.id, { visibleToClient: !p.visibleToClient })}>{p.visibleToClient ? <Icon k="eye" /> : <Icon k="eyeoff" />}</button>}
            {canDelete && <button className="photo-x" onClick={() => setOpen({ ...p, confirmDelete: true })} aria-label="Delete photo">✕</button>}
          </div>
        ))}
      </div>
      {open && !open.confirmDelete && <PhotoViewer photos={[open.data]} caption={`${open.byName || ''} · ${fmtDateTime(open.at)}`} onClose={() => setOpen(null)} />}
      {open?.confirmDelete && (
        <Modal title="Delete photo?" onClose={() => setOpen(null)} footer={<><button className="btn ghost" onClick={() => setOpen(null)}>Keep</button><button className="btn danger-btn" onClick={() => act(() => deleteDoc('photos', open.id, 'Photo'), 'Photo deleted').then(() => setOpen(null))}>Delete</button></>}>
          <img src={open.data} alt="" className="confirm-img" />
        </Modal>
      )}
    </>
  );
}

/* ---------- files: drawings & documents ---------- */
const fmtSize = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');

export function FileList({ projectId, kind, canDelete, canToggle, clientView, clientId, hideEmpty, phone, clientName }) {
  const { teamId } = useScope();
  const base = clientView ? [['clientId', '==', clientId], ['projectId', '==', projectId], ['visibleToClient', '==', true]] : [['projectId', '==', projectId]];
  const all = useCol('files', scoped(base, teamId), !!projectId);
  const files = all.filter((f) => !f.uploading && (!kind || f.kind === kind)).sort((a, b) => b.at - a.at);
  const [busy, setBusy] = useState(null);
  const [del, setDel] = useState(null);
  const [send, setSend] = useState(null);
  const open = async (f, download) => {
    setBusy(f.id);
    try {
      const blob = await fetchFileBlob(f);
      const url = URL.createObjectURL(blob);
      if (download) {
        const a = document.createElement('a');
        a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
      } else {
        window.open(url, '_blank', 'noopener');
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { toast(friendlyError(e), 'err'); }
    setBusy(null);
  };
  if (!files.length) return hideEmpty ? null : <p className="muted small">{t(kind === 'Drawing' ? 'No drawing uploaded yet' : 'No documents yet')}</p>;
  return (
    <>
      <ul className="file-list">
        {files.map((f, i) => (
          <li key={f.id} className={kind === 'Drawing' && i > 0 ? 'old' : ''}>
            <span className="file-ico">{f.type === 'application/pdf' ? 'PDF' : f.type?.startsWith('image/') ? 'IMG' : 'DOC'}</span>
            <div className="file-meta">
              <b>{f.title || f.name}</b>{f.kind === 'Drawing' && <> <Badge tone={i === 0 ? 'green' : 'grey'}>{t('Rev')} {f.rev}{i === 0 ? ' · ' + t('latest') : ''}</Badge></>}
              <div className="muted small">{f.name} · {fmtSize(f.size)} · {f.byName} · {fmtDate(f.at)}
                {!clientView && <> · {f.visibleToClient ? t('Client can see') : t('Office only')}{f.shareWithTeam ? ' · ' + t('Site team can see') : ''}</>}
              </div>
            </div>
            <div className="row gap">
              <button className="btn ghost sm" disabled={busy === f.id} onClick={() => open(f, false)}>{busy === f.id ? t('Opening…') : t('Open')}</button>
              <button className="btn ghost sm" disabled={busy === f.id} onClick={() => open(f, true)}>{t('Download')}</button>
              {!clientView && <button className="btn ghost sm wa-text" onClick={() => setSend(f)}><WaIcon /> WhatsApp</button>}
              {canToggle && <button className="btn ghost sm" onClick={() => updateDoc('files', f.id, { visibleToClient: !f.visibleToClient }, f.title)}>{f.visibleToClient ? 'Hide from client' : 'Show to client'}</button>}
              {canDelete && <button className="icon-btn" aria-label="Delete file" onClick={() => setDel(f)}>✕</button>}
            </div>
          </li>
        ))}
      </ul>
      {send && <ShareSheet title={send.title || send.name} fileName={send.name} phone={phone} text={`Dear ${clientName || 'Sir/Madam'}, please find attached ${send.kind === 'Drawing' ? 'the drawing' : ''} ${send.title || send.name}${send.kind === 'Drawing' ? ' (Rev ' + send.rev + ')' : ''}. — Dee Cee Elevators`.replace(/\s+/g, ' ')} getFile={async () => new File([await fetchFileBlob(send)], send.name, { type: send.type || 'application/octet-stream' })} onClose={() => setSend(null)} />}
      {del && (
        <Modal title="Delete file?" onClose={() => setDel(null)} footer={<><button className="btn ghost" onClick={() => setDel(null)}>Keep</button><button className="btn danger-btn" onClick={() => act(() => deleteFile(del), 'File deleted').then(() => setDel(null))}>Delete</button></>}>
          <p>Delete <b>{del.title || del.name}</b>? Everyone will lose access to it.</p>
        </Modal>
      )}
    </>
  );
}

export function FileUpload({ project, kind = 'Document', nextRev = 0, onDone, onClose }) {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState(kind === 'Drawing' ? `GA drawing – ${project.title}` : '');
  const [rev, setRev] = useState(nextRev);
  const [client, setClient] = useState(kind === 'Drawing');
  const [team, setTeam] = useState(kind === 'Drawing');
  const [pct, setPct] = useState(null);
  const save = async () => {
    if (!file) return toast('Choose a file first', 'err');
    setPct(0);
    try {
      const id = await uploadFile(file, {
        projectId: project.id, clientId: project.clientId, kind, title: title || file.name, rev: kind === 'Drawing' ? Number(rev) : null,
        visibleToClient: client, shareWithTeam: team, teamId: team ? project.teamId || null : null,
      }, setPct);
      toast(kind === 'Drawing' ? 'Drawing uploaded' : 'File uploaded');
      await onDone?.({ id, rev: Number(rev), visibleToClient: client, shareWithTeam: team });
      onClose();
    } catch (e) { toast(friendlyError(e), 'err'); setPct(null); }
  };
  return (
    <Modal title={kind === 'Drawing' ? 'Upload drawing' : 'Upload document'} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={pct !== null} onClick={save}>{pct !== null ? `Uploading ${pct}%` : 'Upload'}</button></>}>
      <div className="form-grid">
        <Field label="File" span={2} hint={`PDF or image, up to ${MAX_FILE_MB} MB`}><input type="file" accept=".pdf,image/*,.dwg,.dxf" onChange={(e) => setFile(e.target.files[0] || null)} /></Field>
        <Field label="Title" span={kind === 'Drawing' ? 1 : 2}><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What this document is" /></Field>
        {kind === 'Drawing' && <Field label="Revision"><input type="number" value={rev} onChange={(e) => setRev(e.target.value)} /></Field>}
      </div>
      <label className="check"><input type="checkbox" checked={client} onChange={(e) => setClient(e.target.checked)} /> Client can see and download it on their portal</label>
      <label className="check"><input type="checkbox" checked={team} onChange={(e) => setTeam(e.target.checked)} /> Site team can see it on their phones</label>
    </Modal>
  );
}

/* ---------- signature pad ---------- */
export function SignaturePad({ onSave, onCancel }) {
  const ref = useRef(null);
  const drawing = useRef(false);
  const [has, setHas] = useState(false);
  useEffect(() => {
    const c = ref.current;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio;
    c.height = c.offsetHeight * ratio;
    const ctx = c.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.strokeStyle = '#111';
  }, []);
  const pos = (e) => { const r = ref.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const down = (e) => { e.preventDefault(); ref.current.setPointerCapture(e.pointerId); drawing.current = true; const ctx = ref.current.getContext('2d'); ctx.beginPath(); ctx.moveTo(...pos(e)); };
  const move = (e) => { if (!drawing.current) return; const ctx = ref.current.getContext('2d'); ctx.lineTo(...pos(e)); ctx.stroke(); setHas(true); };
  const up = () => { drawing.current = false; };
  const clear = () => { const c = ref.current; c.getContext('2d').clearRect(0, 0, c.width, c.height); setHas(false); };
  return (
    <div className="sig">
      <canvas ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} />
      <div className="row gap between">
        <button className="btn ghost sm" onClick={clear}>{t('Clear')}</button>
        <div className="row gap">
          {onCancel && <button className="btn ghost sm" onClick={onCancel}>{t('Cancel')}</button>}
          <button className="btn sm" disabled={!has} onClick={() => onSave(ref.current.toDataURL('image/png'))}>{t('Save signature')}</button>
        </div>
      </div>
    </div>
  );
}

/* ---------- activity feed ---------- */
export function ActivityFeed({ items, showFlags = true, limit }) {
  if (!items.length) return <Empty>No updates yet</Empty>;
  const list = [...items].sort((a, b) => b.at - a.at).slice(0, limit || 999);
  return (
    <ul className="feed">
      {list.map((a) => (
        <li key={a.id}>
          <div className="feed-meta"><b>{a.byName || 'System'}</b><span className="muted"> · {fmtDateTime(a.at)}</span>
            {showFlags && a.visibleToClient && <span className="badge blue tiny">Client sees</span>}
            {showFlags && a.teamId && <span className="badge grey tiny">Site team sees</span>}</div>
          <div className="feed-text">{a.text}</div>
        </li>
      ))}
    </ul>
  );
}

/* ---------- printable documents (Quotation / Tax Invoice / Delivery Challan / PO) ---------- */
export function PrintDoc({ kind, doc, company, onClose }) {
  const cl = useDoc('clients', doc.clientId || null);
  // client no. = the quotation number of this order (or the client's latest order); the old DCC number only if there is none
  const proj = useDoc('projects', doc.projectId || null);
  const clientProjects = useCol('projects', [['clientId', '==', doc.clientId || '-']], !doc.projectId && !!doc.clientId);
  const latest = [...clientProjects].filter((x) => quoteClientNo(x)).sort((a, b) => (b.orderConfirmedAt || 0) - (a.orderConfirmedAt || 0) || (b.createdAt || 0) - (a.createdAt || 0))[0];
  const cno = quoteClientNo(proj || latest);
  const who = titled(cl?.title, doc.clientName || '');
  const t = calcTotals(doc.items || [], doc.gstRate ?? 0, doc.discount || 0);
  const isInvoice = kind === 'Tax Invoice';
  const isChallan = kind === 'Delivery Challan';
  const pos = doc.placeOfSupply || '';
  const intra = pos && company.state ? pos === company.state : (company.gstin || '').slice(0, 2) === (doc.clientGstin || company.gstin || '').slice(0, 2);
  const showHsn = (doc.items || []).some((i) => i.hsn);
  return (
    <PrintFrame title={kind} fileName={`${kind} ${doc.number || ''} ${who}`} onClose={onClose}
      whatsapp={{ phone: doc.phone, text: isInvoice ? `Dear ${who}, please find attached Tax Invoice ${doc.number} dated ${fmtDate(doc.date)} for ${inr(t.total)}${num(doc.paid) < t.total ? ` (balance due ${inr(t.total - num(doc.paid))})` : ''}. — ${company.name}` : `Dear ${doc.clientName || 'Sir/Madam'}, please find attached ${kind} ${doc.number || ''}. — ${company.name}` }}>
      <div className="print-area">
        {doc.status === 'Cancelled' && <div className="pd-cancel">CANCELLED</div>}
        <div className="pd-head">
          <img src={logoUrl} alt="" className="pd-logo" />
          <div className="pd-left">
            <div className="pd-co">{company.name}</div>
            {company.tagline && <div className="pd-small">{company.tagline}</div>}
            <div className="pd-small pre">{company.address}{company.state ? ', ' + company.state : ''}</div>
            <div className="pd-small">{[company.phone, company.email, company.website].filter(Boolean).join(' · ')}</div>
            {company.gstin && <div className="pd-small">GSTIN: {company.gstin}{company.pan ? ' · PAN: ' + company.pan : ''}</div>}
          </div>
          <div className="pd-title">
            <div>{kind.toUpperCase()}</div>
            <div className="pd-small">No: <b>{doc.number}{doc.rev ? ` R${doc.rev}` : ''}</b></div>
            <div className="pd-small">Date: {fmtDate(doc.date)}</div>
            {doc.validTill && <div className="pd-small">Valid till: {fmtDate(doc.validTill)}</div>}
            {doc.dueDate && isInvoice && <div className="pd-small">Due: {fmtDate(doc.dueDate)}</div>}
          </div>
        </div>
        <div className="pd-to">
          <div className="pd-small muted">{isChallan ? 'Deliver to' : kind === 'Purchase Order' ? 'Supplier' : 'Bill to'}</div>
          <b>{who}</b>
          {cno && kind !== 'Purchase Order' && <div className="pd-small">Client No.: <b>{cno}</b></div>}
          {doc.clientContact && <div className="pd-small">{doc.clientContact}</div>}
          <div className="pd-small pre">{doc.address || doc.siteAddress || ''}</div>
          {doc.phone && <div className="pd-small">Ph: {doc.phone}</div>}
          {doc.clientGstin && <div className="pd-small">GSTIN: {doc.clientGstin}</div>}
          {isInvoice && pos && <div className="pd-small">Place of supply: {pos} ({stateCode(pos)})</div>}
          {isChallan && doc.vehicle && <div className="pd-small">Vehicle: {doc.vehicle} {doc.driver ? '· ' + doc.driver : ''}</div>}
        </div>
        {doc.liftSpec && (
          <div className="pd-spec">
            {Object.entries({ 'Lift type': doc.liftSpec.type, 'No. of lifts': doc.lifts, Capacity: doc.liftSpec.capacity, Stops: doc.liftSpec.stops, Speed: doc.liftSpec.speed, Drive: doc.liftSpec.drive, Doors: doc.liftSpec.doorType, Cabin: doc.liftSpec.cabin })
              .filter(([, v]) => v).map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}
          </div>
        )}
        <table className="pd-table">
          <thead><tr><th>#</th><th>Description</th>{showHsn && !isChallan && <th>HSN/SAC</th>}<th className="r">Qty</th>{!isChallan && <><th className="r">Rate</th><th className="r">Amount</th></>}</tr></thead>
          <tbody>
            {(doc.items || []).map((it, i) => (
              <tr key={i}><td>{i + 1}</td><td>{it.desc || it.name}</td>{showHsn && !isChallan && <td>{it.hsn}</td>}<td className="r">{it.qty}</td>{!isChallan && <><td className="r">{inr(it.rate)}</td><td className="r">{inr(num(it.qty) * num(it.rate))}</td></>}</tr>
            ))}
          </tbody>
        </table>
        {!isChallan && (
          <div className="pd-totals">
            <div><span>Subtotal</span><span>{inr(t.subtotal)}</span></div>
            {t.discount > 0 && <div><span>Discount</span><span>− {inr(t.discount)}</span></div>}
            {intra ? (<>
              <div><span>CGST @ {pct(num(doc.gstRate) / 2)}%</span><span>{inr(t.gst / 2)}</span></div>
              <div><span>SGST @ {pct(num(doc.gstRate) / 2)}%</span><span>{inr(t.gst / 2)}</span></div>
            </>) : <div><span>IGST @ {pct(doc.gstRate)}%</span><span>{inr(t.gst)}</span></div>}
            <div className="grand"><span>Total</span><span>{inr(t.total)}</span></div>
            <div className="pd-words">{amountInWords(t.total)}</div>
            {isInvoice && num(doc.paid) > 0 && <div><span>Received</span><span>{inr(doc.paid)}</span></div>}
            {isInvoice && <div className="grand"><span>Balance due</span><span>{inr(t.total - num(doc.paid))}</span></div>}
          </div>
        )}
        {doc.terms && <div className="pd-terms"><b>Terms & Conditions</b><div className="pre">{doc.terms}</div></div>}
        {isInvoice && company.bank && <div className="pd-terms"><b>Bank details</b><div className="pre">{company.bank}</div></div>}
        <div className="pd-sign">
          {isChallan ? <div>Receiver's signature</div> : <div />}
          <div>For {company.name}<br />{company.signature ? <img src={company.signature} alt="" className="pd-sigimg" /> : <><br /><br /></>}<br />Authorised Signatory</div>
        </div>
      </div>
    </PrintFrame>
  );
}

/* Print / PDF window: rendered outside the app so only the document prints */
export function PrintFrame({ title, fileName, onClose, children, whatsapp }) {
  const ref = useRef(null);
  const [fit, setFit] = useState(1);
  // On phones, shrink the A4 pages to the screen width (printing and PDF still use full size)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const box = el.parentElement;
      if (!box) return;
      const prev = el.style.zoom; el.style.zoom = '1';
      const natural = Math.max(el.scrollWidth, ...[...el.querySelectorAll('.sheet, .print-area')].map((x) => x.offsetWidth + 16));
      el.style.zoom = prev;
      const avail = Math.min(box.clientWidth, window.innerWidth - (window.innerWidth < 760 ? 32 : 80)) - 4;
      setFit(natural > avail && avail > 0 ? Math.max(0.3, avail / natural) : 1);
    };
    measure();
    const t = setTimeout(measure, 300);
    window.addEventListener('resize', measure);
    return () => { clearTimeout(t); window.removeEventListener('resize', measure); };
  }, []);
  const [share, setShare] = useState(false);
  const name = (fileName || title || 'document').replace(/\bM\/s\.?/gi, 'M-s').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  const print = () => {
    const old = document.title;
    document.title = name;
    window.print();
    setTimeout(() => { document.title = old; }, 1500);
  };
  return createPortal(
    <div className="print-host">
      <Modal title={title} onClose={onClose} wide footer={<>
        <button className="btn ghost" onClick={onClose}>Close</button>
        <span className="spacer" />
        <button className="btn ghost" onClick={print}>Print</button>
        <button className="btn wa-btn" onClick={() => setShare(true)}><WaIcon /> Send on WhatsApp / PDF</button>
      </>}>
        <div ref={ref} className="pf-fit" style={{ zoom: fit }}>{children}</div>
      </Modal>
      {share && <ShareSheet title={title} fileName={name + '.pdf'} phone={whatsapp?.phone} text={whatsapp?.text} getFile={() => elementToPdf(ref.current, name + '.pdf')} onClose={() => setShare(false)} />}
    </div>,
    document.body,
  );
}

/* ---------- PDF + WhatsApp sharing ---------- */
export const WaIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.6 0-3.1-.4-4.4-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3.9 2.5c.1.2 1.6 2.5 4 3.5 1.5.6 2.1.7 2.8.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.2-.2-.4-.2z" /></svg>
);

// Turn the on-screen document into an A4 PDF file (page-by-page for proposals, auto-split for invoices)
export async function elementToPdf(container, fileName) {
  const [{ jsPDF }, h2c] = await Promise.all([import('jspdf'), import('html2canvas')]);
  const html2canvas = h2c.default || h2c;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const oldZoom = container.style.zoom;
  container.style.zoom = '1';
  try { return await buildPdf(pdf, container, html2canvas, fileName); } finally { container.style.zoom = oldZoom; }
}
async function buildPdf(pdf, container, html2canvas, fileName) {
  const sheets = [...container.querySelectorAll('.sheet')];
  const shot = (el) => html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: 1200, scrollX: 0, scrollY: -window.scrollY });
  if (sheets.length) {
    for (let i = 0; i < sheets.length; i++) {
      const c = await shot(sheets[i]);
      if (i) pdf.addPage();
      pdf.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 210, 297);
    }
  } else {
    const el = container.querySelector('.print-area') || container;
    el.classList.add('pdf-capture');
    try {
      const c = await shot(el);
      const w = 190; const pageH = 277;
      const pxPerMm = c.width / w; const slicePx = Math.floor(pageH * pxPerMm);
      for (let y = 0, i = 0; y < c.height; y += slicePx, i++) {
        const part = document.createElement('canvas');
        part.width = c.width; part.height = Math.min(slicePx, c.height - y);
        const ctx = part.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, part.width, part.height);
        ctx.drawImage(c, 0, y, c.width, part.height, 0, 0, c.width, part.height);
        if (i) pdf.addPage();
        pdf.addImage(part.toDataURL('image/jpeg', 0.9), 'JPEG', 10, 10, w, part.height / pxPerMm);
      }
    } finally { el.classList.remove('pdf-capture'); }
  }
  return new File([pdf.output('blob')], fileName, { type: 'application/pdf' });
}

function saveFile(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
// One WhatsApp number from whatever was typed: "+91 98765-43210", "098765 43210", "9876543210 / 9123456789" → "919876543210" (null if it isn't a number)
export const waNumber = (phone) => {
  const first = String(phone || '').split(/[,;\/]|\bor\b|&/i).map((x) => x.replace(/\D/g, '')).find((d) => d.length >= 10) || '';
  let d = first.replace(/^0+/, '');
  if (d.length === 10) { if (!/^[6-9]/.test(d)) return null; d = '91' + d; } // Indian mobiles start 6–9; 0562… is a landline
  if (/^91\d{10}$/.test(d) && !/^91[6-9]/.test(d)) return null;
  return d.length >= 11 && d.length <= 15 ? d : null;
};
const isPhoneDevice = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
// Phones: wa.me opens the WhatsApp app straight on the chat. Computers: WhatsApp Web opens the chat directly (wa.me shows WhatsApp's own landing page there).
const waUrl = (phone, text, app) => {
  const n = waNumber(phone) || '';
  const t = encodeURIComponent(withSign(text || ''));
  if (app) return `whatsapp://send?phone=${n}&text=${t}`;
  return isPhoneDevice() ? `https://wa.me/${n}?text=${t}` : `https://web.whatsapp.com/send?phone=${n}&text=${t}`;
};

/* Share sheet: builds the file, then lets the user send it on WhatsApp (phone share menu) or download + open the chat */
export function ShareSheet({ title, fileName, phone, text, getFile, onClose }) {
  const [file, setFile] = useState(null);
  const [err, setErr] = useState('');
  const [to, setTo] = useState(phone || '');
  const [msg, setMsg] = useState(text || `Please find attached ${title || 'the document'}. — Dee Cee Elevators`);
  const [sent, setSent] = useState(false);
  useEffect(() => { let on = true; getFile().then((f) => on && setFile(f)).catch((e) => { console.error(e); on && setErr('Could not create the file: ' + (e.message || e)); }); return () => { on = false; }; }, []);
  const mobile = isPhoneDevice();
  const num = waNumber(to);
  const canShareFile = !!(mobile && file && navigator.canShare && navigator.canShare({ files: [file] }));
  const copyMsg = async () => { try { await navigator.clipboard.writeText(msg); return true; } catch { return false; } };
  // Share the PDF alone: with a message added, WhatsApp (iPhone especially) often sends only the text and drops the file
  const sharePdf = async () => {
    const copied = await copyMsg();
    try { await navigator.share({ files: [file] }); setSent(true); toast(copied ? 'Message copied — paste it in the chat if needed' : 'PDF shared'); }
    catch (e) { if (e.name !== 'AbortError') toast('Sharing was blocked — use “Download PDF” and attach it in the chat', 'err'); }
  };
  const openChat = (app) => {
    if (!num) return toast('Check the WhatsApp number — it should be a 10-digit mobile number', 'err');
    window.open(waUrl(num, msg, app), '_blank', 'noopener');
  };
  const downloadAndChat = () => { saveFile(file); openChat(); toast('PDF downloaded — in the chat, tap the attachment (clip) → Document and pick it'); };
  return (
    <Modal title={t('Send on WhatsApp')} onClose={onClose} footer={<button className="btn ghost" onClick={onClose}>{t('Close')}</button>}>
      {err ? <Note tone="red">{err}</Note> : !file ? <div className="row gap"><div className="spinner sm" /> <span className="muted">{t('Preparing PDF…')}</span></div> : (
        <div className="stack">
          <div className="share-file"><span className="file-ico">PDF</span><div><b>{file.name}</b><div className="muted small">{Math.max(1, Math.round(file.size / 1024))} KB</div></div></div>
          <Field label={t('Client WhatsApp number')} hint={to && !num ? '' : num ? '+' + num : ''}><input value={to} onChange={(e) => setTo(e.target.value)} placeholder={t('10-digit mobile number')} inputMode="tel" /></Field>
          {to && !num && <Note tone="red">{t('This doesn’t look like a mobile number (a landline has no WhatsApp). Type the client’s 10-digit WhatsApp number.')}</Note>}
          {!to && <Note tone="amber">{t('No number saved for this client — type it above.')}</Note>}
          <Field label={t('Message')}><textarea rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} /></Field>
          {mobile ? (<>
            {canShareFile && <button className="btn wa-btn wide" onClick={sharePdf}><WaIcon /> {t('1. Send the PDF — pick WhatsApp, then the client')}</button>}
            <button className={'btn wide ' + (canShareFile ? (sent ? 'wa-btn' : 'ghost') : 'wa-btn')} disabled={!num} onClick={() => (canShareFile ? openChat() : downloadAndChat())}><WaIcon /> {canShareFile ? t('2. Send the message to') + ' ' : t('Download PDF & open chat with') + ' '}{num ? to : t('the client')}</button>
            <p className="muted small">{t(canShareFile ? 'Step 1 attaches the PDF itself (WhatsApp shows your chats — search the client’s name or number). Step 2 opens the client’s chat with the message.' : 'The PDF is saved to your phone; in the chat tap the clip → Document to attach it.')}</p>
          </>) : (<>
            <button className="btn wa-btn wide" disabled={!num} onClick={downloadAndChat}><WaIcon /> {t('Download PDF & open chat with')} {num ? to : t('the client')}</button>
            <button className="btn ghost wide" disabled={!num} onClick={() => { saveFile(file); openChat(true); }}>{t('Use the WhatsApp app on this computer instead')}</button>
            <p className="muted small">{t('WhatsApp does not let websites attach a file by themselves. The PDF is downloaded and the client’s chat opens with the message — drag the PDF into the chat, or click the clip → Document.')}</p>
          </>)}
          <button className="btn ghost wide" onClick={() => saveFile(file)}>{t('Download PDF only')}</button>
        </div>
      )}
    </Modal>
  );
}

// "More" menu for actions that are not needed every time; danger items go last, in red
export function MoreMenu({ items, label = 'More' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const list = items.filter(Boolean).filter((it, i, arr) => it !== '-' || (i > 0 && i < arr.length - 1 && arr[i - 1] !== '-'));
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('touchstart', close); document.addEventListener('keydown', close);
    setTimeout(() => ref.current?.querySelector('[role=menuitem]')?.focus(), 0);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('touchstart', close); document.removeEventListener('keydown', close); };
  }, [open]);
  if (!list.length) return null;
  const keyNav = (e) => {
    const els = [...ref.current.querySelectorAll('[role=menuitem]')]; const i = els.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); els[(i + 1) % els.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus(); }
  };
  return (
    <div className="more-menu" ref={ref}>
      <button type="button" className="btn ghost" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>{label} <span aria-hidden="true">▾</span></button>
      {open && (
        <div className="more-pop" role="menu" onKeyDown={keyNav}>
          {list.map((it, i) => (it === '-' ? <hr key={i} /> : it.href
            ? <a key={i} role="menuitem" href={it.href} target="_blank" rel="noreferrer" className={it.danger ? 'danger' : ''} onClick={() => setOpen(false)}>{it.label}</a>
            : <button key={i} type="button" role="menuitem" className={it.danger ? 'danger' : ''} onClick={() => { setOpen(false); it.onClick(); }}>{it.label}</button>))}
        </div>
      )}
    </div>
  );
}

// grey placeholder rows while a list loads
export function Skeleton({ rows = 4 }) {
  return (
    <div className="skel" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skel-row"><i style={{ width: 28 + ((i * 17) % 30) + '%' }} /><i style={{ width: 12 + ((i * 11) % 14) + '%' }} /><i style={{ width: 16 + ((i * 7) % 12) + '%' }} /></div>)}
    </div>
  );
}
