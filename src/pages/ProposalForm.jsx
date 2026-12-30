import { personOf, personTitleOf, clientPersonOf, clientPersonTitleOf, nameFields, clientFields, renameClientEverywhere } from '../clientName';
import React, { useEffect, useId, useState } from 'react';
import { freeMonthsOf, SHAFT_TYPES, isClientPipeShaft } from '../proposal';
import { isAdminU } from '../roles';
import { cleanScope } from '../proposal';
import { currentOfficeView } from '../office';
import { useCol, Modal, Field, Select, act, go, LineItems, useSettings, Note } from '../ui';
import { addDoc, updateDoc, nextSerial, postActivity, me, queryOnce, getOne, setQuiet } from '../data';
import { STATE_NAMES, LEAD_SOURCES, stateFromGstin, stateOfCity, LIFT_HEIGHTS, DOOR_WIDTHS, heightClassOf, DOOR_OPS, DOOR_DIRS, DOOR_PANELS, doorText, doorParts } from '../constants';
import { num, today, addDays, inr, calcTotals, sum, TITLES } from '../utils';
import { quoteTotal } from '../workflow';
import { PresetBar, SavePreset, presetOf, canEditPresets } from './LiftPresets';
import { toast } from '../ui';
import {
  defaultProposal, defaultItems, nextRevRef, baseRefOf, specFromProposal, titleFromProposal, buildRef, cityCode, kgForPersons,
  ORIGINS, LIFT_KINDS, DRIVE_KINDS, OPERATIONS, DOORS, COLORS, PANELS, CEILINGS, FLOORINGS, LOPCOP, BUILDING_TYPES, KEY_FEATURES, CLIENT_SCOPE,
  officesOf, stopsFromFloors,
} from '../proposal';

function Combo({ options, placeholder = 'Pick from the list or type your own', ...p }) {
  const id = useId();
  return (<><input list={id} placeholder={placeholder} {...p} /><datalist id={id}>{options.map((o) => <option key={o} value={o} />)}</datalist></>);
}

// sources where we note who sent the client to us
const REF_SOURCES = ['Referral', 'Architect / Builder'];
// travel / rise: 3.1 m for every stop (G+1 → 2 × 3.1 = 6.2 m, G+2 → 9.3 m)
const FLOOR_HEIGHT = 3.1;
const travelFor = (stops) => { const n = Number(stops) || 0; return n > 0 ? String(Math.round(n * FLOOR_HEIGHT * 10) / 10) : ''; };
// openings: one per stop; front & rear / front & side doors at every stop doubles it (can be changed by hand)
const openingsFor = (stops, side) => { const n = Number(stops) || 0; return n ? (/rear|side openings/i.test(side || '') && !/same side/i.test(side || '') ? n * 2 : n) : ''; };
// who sent the client: for Architect / Builder it is the name in the Architect box
const refName = (f) => (f.source === 'Architect / Builder' ? (f.x.architect || f.referredBy || '') : f.referredBy).trim();

/* Elevator height (7 / 8 / 9 ft) sets the cabin and door heights; door width from the standard list. Any size can still be typed. */
function SizePicker({ x, setX }) {
  const cls = heightClassOf(x.carH, x.entH);
  const pick = (h) => { setX('carH', h.car); setX('entH', h.doors.includes(Number(x.entH)) ? Number(x.entH) : h.doors[0]); };
  return (
    <div className="size-pick">
      <div className="sp-row">
        <span className="field-label">Elevator height</span>
        <div className="sp-opts">
          {LIFT_HEIGHTS.map((h) => (
            <button key={h.k} type="button" className={'sp-btn' + (cls?.k === h.k ? ' on' : '')} onClick={() => pick(h)}>
              <b>{h.n}</b><span>Cabin {h.car} · Door {h.doors.join(' / ')}</span>
            </button>
          ))}
          <span className={'sp-btn custom' + (!cls ? ' on' : '')}><b>Custom</b><span>Type below</span></span>
        </div>
      </div>
      {cls && cls.doors.length > 1 && (
        <div className="sp-row">
          <span className="field-label">Door height for {cls.n}</span>
          <div className="sp-opts">{cls.doors.map((d) => <button key={d} type="button" className={'chip' + (Number(x.entH) === d ? ' on' : '')} onClick={() => setX('entH', d)}>{d} mm</button>)}</div>
        </div>
      )}
      <div className="sp-row">
        <span className="field-label">Door clear width</span>
        <div className="sp-opts">{DOOR_WIDTHS.map((w) => <button key={w} type="button" className={'chip' + (Number(x.entW) === w ? ' on' : '')} onClick={() => setX('entW', w)}>{w}</button>)}</div>
      </div>
      <div className="form-grid four">
        <Field label="Car width (mm)"><input type="number" value={x.carW ?? ''} onChange={(e) => setX('carW', e.target.value)} placeholder="Inside width, mm" /></Field>
        <Field label="Car depth (mm)"><input type="number" value={x.carD ?? ''} onChange={(e) => setX('carD', e.target.value)} placeholder="Inside depth, mm" /></Field>
        <Field label="Car height (mm)"><input type="number" value={x.carH ?? ''} onChange={(e) => setX('carH', e.target.value)} placeholder="Inside height, mm" /></Field>
        <Field label="Clear entrance height (mm)"><input type="number" value={x.entH ?? ''} onChange={(e) => setX('entH', e.target.value)} placeholder="Door clear height, mm" /></Field>
        <Field label="Clear entrance width (mm)"><input type="number" value={x.entW ?? ''} onChange={(e) => setX('entW', e.target.value)} placeholder="Door clear width, mm" /></Field>
        <Field label="Size">{cls ? <div className="sp-tag">{cls.n} elevator</div> : <div className="sp-tag custom">Custom size</div>}</Field>
      </div>
    </div>
  );
}

/* Door: how it opens, which way (telescopic), glass or solid → builds the printed line; the line can still be edited */
function DoorPicker({ x, setX }) {
  const d = doorParts(x.door);
  const set = (patch) => setX('door', doorText({ ...d, ...patch }));
  return (
    <div className="size-pick">
      <div className="sp-row">
        <span className="field-label">Door operation</span>
        <div className="sp-opts">{DOOR_OPS.map((o) => <button key={o.k} type="button" className={'chip' + (d.op === o.k ? ' on' : '')} onClick={() => set({ op: o.k })}>{o.n}</button>)}</div>
      </div>
      {d.op === 'tele' && (
        <div className="sp-row">
          <span className="field-label">Opening direction</span>
          <div className="sp-opts">{DOOR_DIRS.map((v) => <button key={v} type="button" className={'chip' + (d.dir === v ? ' on' : '')} onClick={() => set({ dir: v })}>{v === 'Left to Right' ? 'Left → Right' : 'Right → Left'}</button>)}</div>
        </div>
      )}
      <div className="sp-row">
        <span className="field-label">Door type</span>
        <div className="sp-opts">{DOOR_PANELS.map((v) => <button key={v} type="button" className={'chip' + (d.panel === v ? ' on' : '')} onClick={() => set({ panel: v })}>{v === 'Solid' ? 'Solid door' : v}</button>)}</div>
      </div>
      <Field label="Printed on the quotation as" hint="Filled from the choices above — you can add to it, e.g. the frame finish"><input value={x.door ?? ''} onChange={(e) => setX('door', e.target.value)} placeholder="Door operation and type" /></Field>
    </div>
  );
}

// New quotations start with the office used last time (or the first office in Settings)
function defaultOffice(company) {
  const list = officesOf(company);
  let stored = null; try { stored = localStorage.getItem('dc_quote_office'); } catch { /* ignore */ }
  // the office chosen at the top of the screen (Agra / Jaipur) wins
  const view = currentOfficeView();
  if (view !== 'all' && list.find((y) => y.name === view)) stored = view;
  const o = stored === '' ? null : list.find((y) => y.name === stored) || list[0]; // '' = last time "don't print"
  return o ? { officeName: o.name, officeAddress: o.address } : { officeName: '', officeAddress: '' };
}

/* Quotation no. typed by hand: a plain number becomes the serial of the usual Ref No.; anything else is used exactly as typed */
function typedRef(input, { prefix, state, code, date }) {
  const v = String(input || '').trim();
  if (!v) return null;
  if (/^\d+$/.test(v)) return { refNo: buildRef(prefix, state, code, Number(v), date), serial: Number(v) };
  const m = v.match(/(\d+)[A-Z]?$/);
  return { refNo: v, serial: m ? Number(m[1]) : null };
}
async function checkRefFree(refNo, selfId) {
  const used = (await queryOnce('projects', [['quoteNo', '==', refNo]]).catch(() => [])).filter((x) => x.id !== selfId);
  if (used.length) throw new Error(`Quotation no. ${refNo} is already used for ${used[0].clientName}`);
}
// keep the automatic numbering ahead of any number typed by hand
async function bumpSerial(serial, key = 'QREF') {
  if (!serial) return;
  const cur = (await getOne('counters', key).catch(() => null))?.n || 0;
  if (serial > cur) await setQuiet('counters', key, { n: serial }).catch(() => {});
}
// each office has its own quotation number series: the first office keeps QREF, others QREF_<office>
export const officeSlug = (name) => String(name || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export function serialFor(company, office) {
  const list = officesOf(company);
  if (!office || !list.length || list[0].name === office) return { key: 'QREF', start: company.quoteNextSerial };
  return { key: 'QREF_' + officeSlug(office), start: company['quoteNext_' + officeSlug(office)] || 1 };
}

const STEPS = ['Client & site', 'Lift & shaft', 'Car & finish', 'Price & terms'];

/* Step-by-step quotation in the DCEPL proposal format.
   p = existing client tab (edit) · clientId = start a new enquiry for an existing client */
// what changed between two versions of the order (for the change log)
const LABELS = { floors: 'Floors', stops: 'Stops', openingsN: 'Openings', travel: 'Travel', capacity: 'Capacity', persons: 'Persons', speed: 'Speed', machine: 'Machine', drive: 'Drive', control: 'Control', operation: 'Operation',
  shaftW: 'Shaft width', shaftD: 'Shaft depth', shaftType: 'Shaft made of', shaftNote: 'Shaft details', pit: 'Pit', overhead: 'Overhead', heightClass: 'Elevator height', cabinH: 'Cabin height', doorH: 'Door height', doorW: 'Door width', doorOp: 'Door operation', doorDir: 'Door direction',
  doorPanel: 'Door type', color: 'Lift colour', panels: 'Car panels', ceiling: 'False ceiling', flooring: 'Flooring', flooringNote: 'Flooring note', lopcop: 'LOP / COP', accessDevice: 'Biometric / Numeric / Card device',
  lifts: 'No. of lifts', liftType: 'Lift type', powerMain: 'Main power', powerLight: 'Lighting supply', clientName: 'Client name', architect: 'Architect', features: 'Key features', items: 'Price lines', gstRate: 'GST', discount: 'Discount' };
const human = (k) => LABELS[k] || k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const show = (v) => (v === true ? 'Yes' : v === false || v == null || v === '' ? '—' : Array.isArray(v) ? (v.every((x) => x && x.percent != null) ? v.map((x) => x.percent + '%').join(' / ') : v.length + ' lines') : typeof v === 'object' ? Object.keys(v).filter((k) => v[k]).length + ' ticked' : String(v).slice(0, 60));
const ticked = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.keys(o).filter((k) => o[k]) : null);
export function orderDiff(before, after) {
  const out = [];
  const bx = before.proposal || {}, ax = after.proposal || {};
  new Set([...Object.keys(bx), ...Object.keys(ax)]).forEach((k) => {
    if (/^(officeAddress|stopsAuto|openingsAuto|travelAuto|stateAuto|_)/.test(k)) return;
    if (JSON.stringify(bx[k] ?? '') === JSON.stringify(ax[k] ?? '')) return;
    const tb = ticked(bx[k]), ta = ticked(ax[k]);
    if (tb || ta) { // tick lists (features, client's scope): say what was added and removed
      const add = (ta || []).filter((x) => !(tb || []).includes(x)), rem = (tb || []).filter((x) => !(ta || []).includes(x));
      if (add.length || rem.length) out.push({ k, label: human(k), from: rem.length ? 'Removed: ' + rem.join(', ') : '—', to: add.length ? 'Added: ' + add.join(', ') : '—' });
      return;
    }
    out.push({ k, label: human(k), from: show(bx[k]), to: show(ax[k]) });
  });
  [['siteAddress', 'Site address'], ['siteCity', 'Site city'], ['contactPerson', 'Site contact'], ['contactPhone', 'Contact phone']].forEach(([k, label]) => {
    if ((before[k] || '') !== (after[k] || '')) out.push({ k, label, from: show(before[k]), to: show(after[k]) });
  });
  const bq = before.quote || {}, aq = after.quote || {};
  const lines = (q) => (q.items || []).filter((it) => it.desc || num(it.rate)).map((it) => `${it.desc || 'Line'} × ${num(it.qty) || 1} @ ${inr(num(it.rate))}`);
  const bl = lines(bq), al = lines(aq);
  bl.filter((x) => !al.includes(x)).forEach((x) => out.push({ k: 'item', label: 'Price line', from: x, to: '—' }));
  al.filter((x) => !bl.includes(x)).forEach((x) => out.push({ k: 'item', label: 'Price line', from: '—', to: x }));
  if (num(bq.gstRate ?? 18) !== num(aq.gstRate ?? 18)) out.push({ k: 'gst', label: 'GST', from: num(bq.gstRate ?? 18) + '%', to: num(aq.gstRate ?? 18) + '%' });
  const bt = quoteTotal(before), at = quoteTotal(after);
  if (Math.round(bt) !== Math.round(at)) out.push({ k: 'total', label: 'Quotation total', from: inr(bt), to: inr(at) });
  return out;
}

export default function ProposalForm({ p, clientId, revise, orderEdit, onClose, prefill, onSaved }) {
  const company = useSettings();
  const clients = useCol('clients');
  const staff = useCol('staff');
  const editing = !!p;
  const locked = !!p?.orderConfirmedAt && !orderEdit;
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [savePreset, setSavePreset] = useState(false);
  const [quick, setQuick] = useState(false);
  const [f, setF] = useState(() => {
    const base = defaultProposal(company);
    if (p) {
      return {
        existingId: p.clientId, name: personOf(p), clientTitle: personTitleOf(p), clientCompany: p.clientCompany || '', siteAddress: p.siteAddress || '', siteCity: p.siteCity || '', siteState: p.siteState || '', cityCode: p.proposal?.cityCode || cityCode(p.siteCity),
        x: { ...base, ...(p.proposal || {}), ...(!p.proposal?.architect && p.enquiry?.source === 'Architect / Builder' && p.enquiry?.referredBy ? { architect: p.enquiry.referredBy } : {}) }, items: p.quote?.items?.length ? p.quote.items : defaultItems(company), gstRate: p.quote?.gstRate ?? 18, discount: p.quote?.discount || 0,
        validTill: p.quote?.validTill || addDays(today(), 30), date: p.quote?.date || today(), refNo: p.quote?.refNo || p.quoteNo,
        contactPerson: p.contactPerson || '', contactPhone: p.contactPhone || '',
        source: p.enquiry?.source || '', referredBy: p.enquiry?.referredBy || '', referredPhone: p.enquiry?.referredPhone || '',
        followUpDate: p.enquiry?.followUpDate || '', salesBy: p.salesBy || '', notes: p.enquiry?.notes || '',
      };
    }
    return {
      existingId: clientId || '', manualRef: '', name: '', clientTitle: (clientId && clientPersonTitleOf(clients.find((c) => c.id === clientId) || {})) || '', clientCompany: (clientId && clients.find((c) => c.id === clientId)?.company) || '', contactPerson: '', phone: '', email: '', gstin: '',
      siteAddress: '', siteCity: '', siteState: '', cityCode: '',
      source: 'Phone', referredBy: '', referredPhone: '', followUpDate: addDays(today(), 2), salesBy: me()?.staffId || '', notes: '',
      x: { ...base, ...defaultOffice(company) }, items: defaultItems(company), gstRate: company.defaultGst ?? 18, discount: 0, validTill: addDays(today(), 30), date: today(),
      ...(prefill || {}), // e.g. an enquiry from the website
    };
  });
  const existing = clients.find((c) => c.id === f.existingId);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  // unsaved work is kept on this phone/computer until it is saved, so a call or a closed window never loses it
  const draftKey = `dc_qdraft_${me()?.id || ''}_${p ? p.id + (revise ? '_rev' : orderEdit ? '_ord' : '') : 'new_' + (clientId || '')}`;
  const [start] = useState(() => JSON.stringify(f));
  const [draft, setDraft] = useState(() => {
    if (locked) return null;
    try { const d = JSON.parse(localStorage.getItem(draftKey) || 'null'); return d && Date.now() - d.at < 21 * 86400000 && JSON.stringify(d.f) !== JSON.stringify(f) ? d : null; } catch { return null; }
  });
  const dropDraft = () => { try { localStorage.removeItem(draftKey); } catch { /* ignore */ } };
  useEffect(() => {
    if (locked || draft) return undefined; // don't overwrite an older draft until the user chooses
    const t = setTimeout(() => { try { if (JSON.stringify(f) === start) localStorage.removeItem(draftKey); else localStorage.setItem(draftKey, JSON.stringify({ at: Date.now(), step, f })); } catch { /* storage full or blocked */ } }, 500);
    return () => clearTimeout(t);
  }, [f, step, draft]); // eslint-disable-line react-hooks/exhaustive-deps
  const b = (k) => ({ value: f[k] ?? '', onChange: (e) => set(k, e.target.value) });
  const setX = (k, v) => setF((s) => ({ ...s, x: { ...s.x, [k]: v } }));
  // a preset fills the lift set-up (and its prices, if saved with them); the site details stay as typed
  const applyPreset = (ps) => {
    setF((s) => ({ ...s, presetName: ps.name, x: { ...s.x, ...presetOf(ps.x) }, ...(ps.items?.length ? { items: ps.items.map((i) => ({ ...i })), gstRate: ps.gstRate ?? s.gstRate } : {}) }));
    toast(`“${ps.name}” applied${ps.items?.some((i) => Number(i.rate) > 0) ? ' with its prices' : ''} — now enter floors and shaft size`);
  };
  const bx = (k) => ({ value: f.x[k] ?? '', onChange: (e) => setX(k, e.target.value) });
  const payTotal = sum(f.x.payTerms || [], (t) => num(t.percent));
  const sub = calcTotals(f.items, 0, f.discount).taxable;
  const sub0 = calcTotals(f.items, 0, 0).taxable; // before discount
  const limits = isAdminU(me()) ? {} : me()?.limits || {};
  const total = calcTotals(f.items, f.gstRate, f.discount).total;
  const refPreview = f.refNo || buildRef(company.quotePrefix, f.siteState || existing?.state, f.cityCode || cityCode(f.siteCity || existing?.city), '####', f.date);

  const pickExisting = (id) => {
    const c = clients.find((x) => x.id === id);
    setF((s) => ({ ...s, existingId: id, clientTitle: (c && clientPersonTitleOf(c)) || s.clientTitle || '', clientCompany: c?.company || '', siteAddress: s.siteAddress || c?.address || '', siteCity: s.siteCity || c?.city || '', siteState: s.siteState || c?.state || '', cityCode: s.cityCode || cityCode(c?.city) }));
  };

  const validate = () => {
    if (!editing && !existing && (!f.name.trim() || !f.phone.trim())) { setStep(0); return 'Enter the client name and phone number'; }
    if (!editing && !f.clientTitle) { setStep(0); return 'Choose Mr. / Mrs. / Ms. / Dr. / M/s. for the client (or None)'; }
    if (f.x.architect?.trim() && !f.x.architectTitle && !editing) { return 'Choose Mr. / Mrs. / Ms. / Dr. / M/s. for the architect (or None)'; }
    if (f.source === 'Referral' && !f.referredBy.trim()) { setStep(0); return 'Enter who referred this client'; }
    if (!f.siteState) { setStep(0); return 'Select the state of the site (needed for GST and the reference number)'; }
    if (Math.round(payTotal) !== 100) { setStep(3); return `Payment terms add up to ${payTotal}% — they must total 100%`; }
    return null;
  };

  const save = async () => {
    const err = validate();
    if (err) return act(async () => { throw new Error(err); });
    setBusy(true);
    try {
      await act(async () => {
        const x = { ...f.x, cityCode: f.cityCode || cityCode(f.siteCity) };
        const spec = specFromProposal(x);
        if (editing) {
          let quote = { ...(p.quote || {}), items: f.items, gstRate: num(f.gstRate), discount: num(f.discount), validTill: f.validTill, terms: '' };
          const extra = {};
          // Quotation no. changed by hand
          const oldRef = p.quote?.refNo || p.quoteNo;
          const t = !revise && f.refNo.trim() !== oldRef ? typedRef(f.refNo, { prefix: company.quotePrefix, state: f.siteState, code: x.cityCode, date: p.quote?.date || f.date }) : null;
          if (t) {
            await checkRefFree(t.refNo, p.id);
            const rev = Number(p.quote?.rev) || 0;
            quote = { ...quote, refNo: t.refNo, number: t.refNo, baseRef: rev > 0 && /[A-Z]$/.test(t.refNo) ? t.refNo.slice(0, -1) : t.refNo, ...(t.serial ? { serial: t.serial } : {}) };
            extra.quoteNo = t.refNo;
            await bumpSerial(t.serial, serialFor(company, p.office || x.officeName).key);
          }
          if (revise) {
            // Keep the old version exactly as it was sent, then issue the new one as …A, …B
            const old = { refNo: p.quote?.refNo || p.quoteNo, rev: Number(p.quote?.rev) || 0, quote: p.quote || {}, proposal: p.proposal || {}, siteAddress: p.siteAddress || '', siteCity: p.siteCity || '', siteState: p.siteState || '', savedAt: Date.now(), by: me()?.name || '' };
            const rev = (Number(p.quote?.rev) || 0) + 1;
            const refNo = nextRevRef(p);
            quote = { ...quote, baseRef: baseRefOf(p), rev, refNo, number: refNo, date: today(), validTill: addDays(today(), 30) };
            Object.assign(extra, { quoteNo: refNo, revisions: [...(p.revisions || []), old] });
          }
          // keep everything already on the enquiry (status, lost reason…) and save what was changed here
          const enquiry = {
            ...(p.enquiry || {}), source: f.source, referredBy: refName(f), referredPhone: f.referredPhone.trim(), notes: f.notes,
            ...(p.status === 'Enquiry' ? { followUpDate: f.followUpDate, status: total > 0 && ['New', 'Contacted', 'Site Visit'].includes(p.enquiry?.status) ? 'Quoted' : p.enquiry?.status || 'New' } : {}),
          };
          const sales = staff.find((s) => s.id === f.salesBy);
          // company typed → the software shows the company; the person stays for the quotation
          const pTitle = f.clientTitle === 'None' ? '' : f.clientTitle || personTitleOf(p) || '';
          const nf = nameFields(f.clientCompany, personOf(p), pTitle, p.clientName);
          await updateDoc('projects', p.id, {
            proposal: x, quote, liftSpec: spec, lifts: num(x.lifts) || 1, title: titleFromProposal(x),
            siteAddress: f.siteAddress, siteCity: f.siteCity, siteState: f.siteState, enquiry, ...(x.officeName ? { office: x.officeName } : {}),
            ...nf, contactPerson: f.contactPerson, contactPhone: f.contactPhone, salesBy: f.salesBy || '', salesName: sales?.name || (f.salesBy ? p.salesName : '') || p.salesName || '', ...extra,
          }, extra.quoteNo || p.quoteNo);
          if (orderEdit) {
            // keep a record of what the client changed after the order, and tell the teams
            const after = { proposal: x, quote, siteAddress: f.siteAddress, siteCity: f.siteCity, contactPerson: f.contactPerson, contactPhone: f.contactPhone };
            const diff = orderDiff(p, after);
            if (diff.length) {
              const entry = { at: Date.now(), by: me()?.name || '', reason: (f.changeReason || '').trim(), changes: diff, before: { proposal: p.proposal || {}, quote: p.quote || {}, siteAddress: p.siteAddress || '', siteCity: p.siteCity || '' } };
              await updateDoc('projects', p.id, { orderChanges: [...(p.orderChanges || []), entry] }, p.code);
              const short = diff.slice(0, 4).map((d) => `${d.label}: ${d.from} → ${d.to}`).join('; ') + (diff.length > 4 ? ` and ${diff.length - 4} more` : '');
              await postActivity({ projectId: p.id, clientId: p.clientId, text: `Order details changed${entry.reason ? ' (' + entry.reason + ')' : ''}: ${short}.${p.drawing?.status && p.drawing.status !== 'Pending' && diff.some((d) => !['contactPerson', 'contactPhone', 'total'].includes(d.k)) ? ' Drawing team: check if the drawing needs a new revision.' : ''}`, visibleToClient: false, kind: 'stage' });
            }
          }
          if (nf.clientName !== p.clientName && p.clientId) {
            const cl = clients.find((c) => c.id === p.clientId);
            if (cl && cl.name === p.clientName) {
              const cf = clientFields(nf.clientCompany, personOf(p), pTitle);
              await updateDoc('clients', cl.id, cf, cf.name).catch(() => {});
              await renameClientEverywhere(cl.id, cl.name, { ...cl, ...cf }, p.id);
            }
          }
          if (t) await postActivity({ projectId: p.id, clientId: p.clientId, text: `Quotation no. changed from ${oldRef} to ${t.refNo}.`, visibleToClient: false, kind: 'quote' });
          if (revise) await postActivity({ projectId: p.id, clientId: p.clientId, text: `Quotation revised: ${extra.quoteNo} replaces ${p.quote?.refNo || p.quoteNo} (old version kept).`, visibleToClient: false, kind: 'quote' });
          dropDraft();
          onClose();
          return;
        }
        // Quotation no.: typed by hand (checked before anything is saved), or the next automatic number
        const typed = typedRef(f.manualRef, { prefix: company.quotePrefix, state: f.siteState, code: x.cityCode, date: f.date });
        const office = x.officeName || officesOf(company)[0]?.name || '';
        const ser = serialFor(company, office);
        if (typed) { await checkRefFree(typed.refNo); await bumpSerial(typed.serial, ser.key); }
        let cid = existing?.id;
        const ttl = f.clientTitle === 'None' ? '' : f.clientTitle;
        const coName = (f.clientCompany || '').trim();
        const person = existing ? clientPersonOf(existing) : f.name.trim();
        const pTitle = ttl || (existing ? clientPersonTitleOf(existing) : '');
        if (existing && ((coName && coName !== (existing.company || '')) || (ttl && !clientPersonTitleOf(existing)))) {
          // a company typed for an existing client: the client is shown by the company from now on
          const cf = clientFields(coName || existing.company, person, pTitle);
          await updateDoc('clients', existing.id, cf, cf.name).catch(() => {});
          if (cf.name !== existing.name) await renameClientEverywhere(existing.id, existing.name, { ...existing, ...cf });
        }
        const c = existing || { ...clientFields(coName, person, ttl), contactPerson: f.contactPerson || person, phone: f.phone.trim(), email: f.email, address: f.siteAddress.replace(/\n/g, ', '), city: f.siteCity, state: f.siteState || stateFromGstin(f.gstin), gstin: (f.gstin || '').toUpperCase() };
        if (!cid) cid = await addDoc('clients', { ...c, ...(office ? { office } : {}) }, c.name);
        const serial = typed ? typed.serial : await nextSerial(ser.key, ser.start);
        const refNo = typed ? typed.refNo : buildRef(company.quotePrefix, f.siteState, x.cityCode, serial, f.date);
        const sales = staff.find((s) => s.id === f.salesBy);
        const pid = await addDoc('projects', {
          quoteNo: refNo, ...(office ? { office } : {}), clientId: cid, ...nameFields(coName || (existing && existing.company) || '', person, pTitle, c.name), contactPerson: f.contactPerson || c.contactPerson || person || '', contactPhone: c.phone || '',
          siteAddress: f.siteAddress, siteCity: f.siteCity, siteState: f.siteState,
          title: titleFromProposal(x), lifts: num(x.lifts) || 1, liftSpec: spec, proposal: x, status: 'Enquiry',
          enquiry: { status: total > 0 ? 'Quoted' : 'New', source: f.source, ...(REF_SOURCES.includes(f.source) && refName(f) ? { referredBy: refName(f), referredPhone: f.referredPhone.trim() } : {}), followUpDate: f.followUpDate, notes: f.notes },
          salesBy: f.salesBy || '', salesName: sales?.name || me()?.name || '',
          quote: { number: refNo, refNo, serial, rev: 0, date: f.date, validTill: f.validTill, items: f.items, gstRate: num(f.gstRate), discount: num(f.discount) },
        }, refNo);
        dropDraft();
        onSaved?.(pid);
        onClose();
        go('orders/' + pid);
      }, revise ? `Revised quotation ${nextRevRef(p)} created — old version kept` : editing ? 'Quotation saved' : 'Client tab & quotation created');
    } finally { setBusy(false); }
  };

  const floorsField = (
    <Field label="Floors"><input value={f.x.floors ?? ''} onChange={(e) => {
          const v = e.target.value; const n = stopsFromFloors(v);
          setF((s) => {
            const x = { ...s.x, floors: v };
            if (s.x.stopsAuto !== false) { x.stops = n; x.stopsAuto = true; }
            if (s.x.travelAuto !== false) { x.travel = travelFor(x.stops); x.travelAuto = true; }
            if (s.x.openingsAuto !== false) { x.openingsN = openingsFor(x.stops, x.openings); x.openingsAuto = true; }
            return { ...s, x };
          });
        }} placeholder="Floors served, written as G+…" /></Field>
  );
  const shaftFields = (
    <>
      <h4 className="section-title">Required shaft sizes (mm)</h4>
      <div className="form-grid four">
        <Field label="Hoistway width"><input type="number" {...bx('shaftW')} placeholder="Width in mm" /></Field>
        <Field label="Hoistway depth"><input type="number" {...bx('shaftD')} placeholder="Depth in mm" /></Field>
        <Field label="Pit depth"><input type="number" {...bx('pit')} placeholder="Depth in mm" /></Field>
        <Field label="Overhead"><input type="number" {...bx('overhead')} placeholder="Height in mm" /></Field>
        <Field label="Overhead note"><Combo options={['Top Slab', 'Below Machine Room']} {...bx('overheadNote')} /></Field>
      </div>
    </>
  );
  const priceFields = (
    <>
      <LineItems lockRates={!!limits.noPriceEdit} items={f.items} onChange={(v) => set('items', v)} gstRate={f.gstRate} discount={f.discount} onGst={(v) => set('gstRate', v)} onDiscount={num(f.discount) > 0 ? (v) => set('discount', v) : undefined} defaultHsn={company.hsnSupply || ''} />
      <p className="muted small">Printed as: {inr(sub)} + GST {+num(f.gstRate).toFixed(2)}% extra · Total with GST {inr(total)} · You can type the GST % or the GST amount in rupees</p>
    </>
  );
  const steps = [
    /* 1 — client & site */
    <>
      {!editing && !quick && <PresetBar onApply={(ps) => { applyPreset(ps); setQuick(true); }} />}
      {!editing && <div className="form-grid"><Field label="Existing client?" span={2}><Select options={clients.map((c) => ({ value: c.id, label: c.company && clientPersonOf(c) ? `${c.name} — ${clientPersonOf(c)}` : c.name }))} placeholder="— No, this is a new client —" value={f.existingId} onChange={(e) => pickExisting(e.target.value)} /></Field>{existing && <Field label="Company name (if any)" hint="Prints first on the quotation"><input {...b('clientCompany')} placeholder="Leave blank for a person" /></Field>}{existing && <Field label="Title *" hint="Printed before the client's name"><select value={f.clientTitle || ''} onChange={(e) => setF((s) => ({ ...s, clientTitle: e.target.value }))}><option value="">— Choose —</option>{TITLES.map((t) => <option key={t}>{t}</option>)}<option value="None">None</option></select></Field>}</div>}
      {editing && (
        <div className="form-grid">
          <Field label="Company name (if any)" hint="Prints first on the quotation, above the person's name"><input {...b('clientCompany')} placeholder="e.g. ABC Builders Pvt. Ltd. — leave blank for a person" /></Field>
          <Field label="Person" hint="To change the person's name, use Clients → Edit"><div className="title-row"><select className="title-sel" value={f.clientTitle || ''} onChange={(e) => setF((s) => ({ ...s, clientTitle: e.target.value }))} aria-label="Title"><option value="">Title</option>{TITLES.map((t) => <option key={t}>{t}</option>)}<option value="None">None</option></select><input value={personOf(p) || '—'} disabled /></div></Field>
          <Field label="Contact person"><input {...b('contactPerson')} placeholder="Person we will deal with" /></Field>
          <Field label="Contact phone" hint="Printed on the quotation"><input {...b('contactPhone')} inputMode="tel" placeholder="10-digit mobile number" /></Field>
        </div>
      )}
      {!editing && !existing && (
        <div className="form-grid">
          <Field label="Company name (if any)" span={2} hint="Prints first on the quotation, above the person's name"><input {...b('clientCompany')} placeholder="e.g. ABC Builders Pvt. Ltd. — leave blank for a person" /></Field>
          <Field label="Person's name (as printed) *" hint="Choose Mr. / Mrs. / Ms. / Dr. / M/s. — it prints before the name and in the PDF name"><div className="title-row"><select className="title-sel" value={f.clientTitle || ''} onChange={(e) => setF((s) => ({ ...s, clientTitle: e.target.value }))} aria-label="Title"><option value="">Title</option>{TITLES.map((t) => <option key={t}>{t}</option>)}<option value="None">None</option></select><input {...b('name')} autoFocus placeholder="Client's full name" /></div></Field>
          <Field label="Phone *"><input {...b('phone')} inputMode="tel" placeholder="10-digit mobile number" /></Field>
          <Field label="Contact person (if different)"><input {...b('contactPerson')} placeholder="Person we will deal with, if not the client" /></Field>
          <Field label="Email"><input type="email" {...b('email')} placeholder="Client's email address" /></Field>
          <Field label="GSTIN (if any)"><input {...b('gstin')} placeholder="15-character GST number — leave blank if none" /></Field>
        </div>
      )}
      <div className="form-grid">
        <Field label="Building type"><Combo options={BUILDING_TYPES} {...bx('buildingType')} placeholder="House, hospital, mall… pick or type" /></Field>
        <Field label="Site address" span={2} hint="One line per row, as it should print"><textarea rows={2} {...b('siteAddress')} placeholder="House / plot no., colony, area — where the lift will be installed" /></Field>
        <Field label="City"><input value={f.siteCity} onChange={(e) => setF((s) => {
          const city = e.target.value; const st = stateOfCity(city);
          // fill the state from the city, unless someone picked the state by hand
          return { ...s, siteCity: city, cityCode: s.cityCodeTouched ? s.cityCode : cityCode(city), ...(st && (!s.siteState || s.stateAuto) ? { siteState: st, stateAuto: true } : !st && s.stateAuto ? { siteState: '', stateAuto: false } : {}) };
        })} placeholder="City of the site" /></Field>
        <Field label="State *" hint={f.stateAuto && f.siteState ? 'From the city — change if needed' : ''}><Select options={STATE_NAMES} value={f.siteState} onChange={(e) => setF((s) => ({ ...s, siteState: e.target.value, stateAuto: false }))} /></Field>
        {!editing ? (
          <Field label="Quotation no." hint={f.manualRef.trim() ? 'Ref: ' + (typedRef(f.manualRef, { prefix: company.quotePrefix, state: f.siteState || existing?.state, code: f.cityCode || cityCode(f.siteCity || existing?.city), date: f.date })?.refNo || '') : 'Leave blank for the next number. Type only the serial number, or the full Ref No.'}>
            <input {...b('manualRef')} placeholder={'Automatic — ' + refPreview.replace('####', 'next no.')} />
          </Field>
        ) : !revise && (
          <Field label="Quotation no." hint={f.refNo.trim() !== (p.quote?.refNo || p.quoteNo) ? 'Will change to: ' + (typedRef(f.refNo, { prefix: company.quotePrefix, state: f.siteState, code: f.cityCode, date: p.quote?.date || f.date })?.refNo || '') + ' — the client sees the new number' : 'Change only if it is wrong. Type the full Ref No. or only the serial number.'}>
            <input {...b('refNo')} disabled={locked} />
          </Field>
        )}
        <Field label="City code (for Ref No.)" hint={'Ref: ' + refPreview}><input value={f.cityCode} maxLength={4} onChange={(e) => setF((s) => ({ ...s, cityCode: e.target.value.toUpperCase(), cityCodeTouched: true }))} placeholder="Filled from the city — change if needed" /></Field>
        <Field label="Architect"><div className="title-row"><select className="title-sel" value={f.x.architectTitle || ''} onChange={(e) => setX('architectTitle', e.target.value)} aria-label="Architect title"><option value="">Title</option>{TITLES.map((t) => <option key={t}>{t}</option>)}<option value="None">None</option></select><input {...bx('architect')} placeholder="Architect's name, if any" /></div></Field>
        <Field label="Site supervisor"><input {...bx('siteSupervisor')} placeholder="Person in charge at site, if any" /></Field>
        <Field label="Site visit (date / by)"><input {...bx('siteVisit')} placeholder="Date of visit and who visited" /></Field>
        <>
          <Field label="Enquiry source"><Select options={LEAD_SOURCES.includes(f.source) || !f.source ? LEAD_SOURCES : [f.source, ...LEAD_SOURCES]} placeholder={editing ? '— not set —' : false} {...b('source')} /></Field>
          {REF_SOURCES.includes(f.source) && <>
            {f.source === 'Referral'
              ? <Field label="Referred by *"><input {...b('referredBy')} autoFocus placeholder="Name of the person who referred this client" /></Field>
              // architect / builder: the name is the one in the “Architect” box — not asked twice
              : <Field label="Architect / builder" hint={f.x.architect?.trim() ? 'From the Architect box above' : 'Type the name in the Architect box above'}><input value={f.x.architect || ''} onChange={(e) => setX('architect', e.target.value)} placeholder="Architect's name, if any" /></Field>}
            <Field label={f.source === 'Referral' ? "Referrer's phone (optional)" : "Architect's phone (optional)"}><input {...b('referredPhone')} inputMode="tel" placeholder="10-digit mobile number" /></Field>
          </>}
          {(!editing || p.status === 'Enquiry') && <Field label="Next follow-up"><input type="date" {...b('followUpDate')} /></Field>}
          <Field label={officesOf(company).length > 1 ? 'Office *' : 'Quotation sent from office'} hint={officesOf(company).length > 1 ? (editing ? 'Which office this enquiry belongs to' : 'Which office this enquiry belongs to — its own quotation number series') : 'Its address prints under the sign-off'}>
            <Select options={officesOf(company).map((o) => o.name)} placeholder={officesOf(company).length > 1 ? false : "— Don't print an office address —"} value={f.x.officeName || (officesOf(company).length > 1 ? officesOf(company)[0].name : '')} onChange={(e) => { const o = officesOf(company).find((y) => y.name === e.target.value); setX('officeName', o?.name || ''); setX('officeAddress', f.x.noOfficeAddress ? '' : o?.address || ''); try { localStorage.setItem('dc_quote_office', o?.name || ''); } catch { /* ignore */ } }} />
            {officesOf(company).length > 1 && <label className="check small"><input type="checkbox" checked={!f.x.noOfficeAddress} onChange={(e) => { const o = officesOf(company).find((y) => y.name === (f.x.officeName || officesOf(company)[0].name)); setX('noOfficeAddress', !e.target.checked); setX('officeAddress', e.target.checked ? o?.address || '' : ''); }} /> Print its address under the sign-off</label>}
          </Field>
          <Field label="Sales person (signs page 1)"><Select options={staff.filter((s) => s.active !== false).map((s) => ({ value: s.id, label: s.name }))} {...b('salesBy')} /></Field>
          <Field label="Notes" span={2}><input {...b('notes')} placeholder="Anything the client asked for or mentioned (not printed)" /></Field>
        </>
      </div>
    </>,
    /* 2 — lift & shaft */
    <>
      <PresetBar locked={locked || orderEdit} onApply={applyPreset} onSave={canEditPresets(me()) ? () => setSavePreset(true) : null} />
      <div className="form-grid four">
        <Field label="Make"><Select options={ORIGINS} placeholder={false} {...bx('origin')} /></Field>
        <Field label="Lift type"><Select options={LIFT_KINDS} placeholder={false} {...bx('liftKind')} /></Field>
        <Field label="Drive"><Select options={DRIVE_KINDS} placeholder={false} {...bx('drive')} /></Field>
        <Field label="No. of lifts"><input type="number" min="1" {...bx('lifts')} placeholder="How many lifts" /></Field>
        <Field label="Persons"><input type="number" value={f.x.persons} onChange={(e) => setF((s) => ({ ...s, x: { ...s.x, persons: e.target.value, capacityKg: kgForPersons(e.target.value) } }))} placeholder="Passengers" /></Field>
        <Field label="Load (kg)" hint="Filled from persons (68 kg each)"><input type="number" {...bx('capacityKg')} placeholder="Load in kg" /></Field>
        <Field label="Speed (mps)"><input {...bx('speed')} placeholder="Metres per second" /></Field>
        <Field label="Travel / rise (mtr)" hint={f.x.travelAuto !== false && f.x.travel ? '3.1 m per floor — you can change it' : ''}><input value={f.x.travel ?? ''} onChange={(e) => { const v = e.target.value; setF((s) => ({ ...s, x: { ...s.x, travel: v, travelAuto: false } })); }} inputMode="decimal" placeholder="Lowest to top floor, in metres" /></Field>
        {/* floors → stops → openings fill themselves; typing in stops or openings yourself stops the auto-fill for that box */}
        {floorsField}
        <Field label="Stops" hint={f.x.stopsAuto !== false && f.x.stops ? 'From the floors — you can change it' : ''}><input type="number" value={f.x.stops ?? ''} onChange={(e) => {
          const v = e.target.value;
          setF((s) => ({ ...s, x: { ...s.x, stops: v, stopsAuto: false, ...(s.x.openingsAuto !== false ? { openingsN: openingsFor(v, s.x.openings), openingsAuto: true } : {}), ...(s.x.travelAuto !== false ? { travel: travelFor(v), travelAuto: true } : {}) } }));
        }} placeholder="Number of stops" /></Field>
        <Field label="No. of openings" hint={f.x.openingsAuto !== false && f.x.openingsN ? 'From the stops — you can change it' : ''}><input type="number" value={f.x.openingsN ?? ''} onChange={(e) => setF((s) => ({ ...s, x: { ...s.x, openingsN: e.target.value, openingsAuto: false } }))} placeholder="Number of landing doors" /></Field>
        <Field label="Opening side"><Combo options={['All Openings on same side', 'Front & rear openings', 'Front & side openings']} value={f.x.openings ?? ''} onChange={(e) => {
          const v = e.target.value;
          setF((s) => ({ ...s, x: { ...s.x, openings: v, ...(s.x.openingsAuto !== false ? { openingsN: openingsFor(s.x.stops, v), openingsAuto: true } : {}) } }));
        }} /></Field>
        <Field label="Machine" span={2}><Combo options={['2.8 KW Gearless Traction Machine (Sharp/Techtronic)', '3.7 KW Gearless Traction Machine (Sharp/Techtronic)', '5.5 KW Gearless Traction Machine (Montanari)', '7.5 KW Geared Traction Machine']} {...bx('machine')} /></Field>
        <Field label="Drive & control"><Combo options={['Microprocessor with V3F Drive']} {...bx('control')} /></Field>
        <Field label="Operation"><Combo options={OPERATIONS} {...bx('operation')} /></Field>
      </div>
      {shaftFields}
      <h4 className="section-title">Shaft construction</h4>
      <div className="form-grid">
        <Field label="Shaft made of" hint={isClientPipeShaft(f.x) ? 'Adds “MS pipe shaft structure as per our drawing” to the client\'s scope' : 'Leave blank if not needed on the quotation'}><Combo options={SHAFT_TYPES} {...bx('shaftType')} placeholder="Pick or type — e.g. MS pipe structure — by client" /></Field>
        <Field label="Shaft details" hint="Printed under the shaft size"><input {...bx('shaftNote')} placeholder="e.g. 50×50 mm MS square pipe, 3 mm thick, with glass / ACP cladding" /></Field>
      </div>
    </>,
    /* 3 — car & finish */
    <>
      <SizePicker x={f.x} setX={setX} />
      <div className="form-grid four">
        <span /><span />
      </div>
      <DoorPicker x={f.x} setX={setX} />
      <div className="form-grid four">
        <Field label="Lift colour (car + doors)"><Combo options={COLORS} {...bx('color')} /></Field>
        <Field label="Car panels" span={2}><Combo options={PANELS} {...bx('panels')} /></Field>
        <Field label="LOP / COP"><Combo options={LOPCOP} {...bx('lopcop')} />
          <label className="check small"><input type="checkbox" checked={!!f.x.accessDevice} onChange={(e) => setX('accessDevice', e.target.checked)} /> Biometric / Numeric / Card device</label>
        </Field>
        <Field label="False ceiling" span={2}><Combo options={CEILINGS} {...bx('ceiling')} /></Field>
        <Field label="Flooring" span={2}><Combo options={FLOORINGS} {...bx('flooring')} /></Field>
        <Field label="Flooring note" span={4}><input {...bx('flooringNote')} placeholder="Anything extra about the flooring (optional)" /></Field>
        <Field label="Main power supply" span={2}><input {...bx('powerMain')} placeholder="Phase, voltage and frequency needed" /></Field>
        <Field label="Lighting supply" span={2}><input {...bx('powerLight')} placeholder="Supply needed for cabin lights & fan" /></Field>
      </div>
      <h4 className="section-title">Key features — untick any that are not included (they won't be printed)</h4>
      <Checks list={KEY_FEATURES} value={f.x.features} onChange={(v) => setX('features', v)} />
    </>,
    /* 4 — price & terms */
    <>
      <h4 className="section-title">Project cost — amounts before GST</h4>
      {limits.noPriceEdit && <p className="muted small">Prices are set by the owner — pick a lift preset for the price, or ask the owner to change it.</p>}
      {priceFields}
      <div className="form-grid">
        <Field label="Note after GST line" span={2}><input {...bx('freightNote')} placeholder="Printed under the price (freight, unloading…)" /></Field>
        <Field label="Quotation valid till"><input type="date" {...b('validTill')} /></Field>
        <Field label="Delivery timeline"><input {...bx('delivery')} placeholder="Time from advance / drawing approval to delivery" /></Field>
        <Field label="AMC without material (% per year)"><input type="number" {...bx('amcWithout')} placeholder="% of lift cost" /></Field>
        <Field label="Comprehensive AMC (% per year)"><input type="number" {...bx('amcComp')} placeholder="% of lift cost" /></Field>
      </div>
      <h4 className="section-title">Payment terms {Math.round(payTotal) !== 100 && <span className="danger-text small">(total {payTotal}% — must be 100%)</span>}</h4>
      <table className="lines-table"><tbody>
        {(f.x.payTerms || []).map((t, i) => (
          <tr key={i}>
            <td style={{ width: 90 }}><input type="number" className="r" placeholder="%" value={t.percent} onChange={(e) => setX('payTerms', f.x.payTerms.map((y, j) => (j === i ? { ...y, percent: e.target.value } : y)))} /></td>
            <td><input placeholder="When this part is paid" value={t.label} onChange={(e) => setX('payTerms', f.x.payTerms.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))} /></td>
            <td style={{ width: 36 }}><button className="icon-btn" onClick={() => setX('payTerms', f.x.payTerms.filter((_, j) => j !== i))}>✕</button></td>
          </tr>
        ))}
      </tbody></table>
      <button className="btn ghost sm" onClick={() => setX('payTerms', [...(f.x.payTerms || []), { percent: 0, label: '' }])}>+ Add payment stage</button>
      <h4 className="section-title">Client scope — untick anything DeeCee will do instead (it won't be printed)</h4>
      <Checks list={CLIENT_SCOPE} value={cleanScope(f.x.clientScope)} onChange={(v) => setX('clientScope', cleanScope(v))} />
      <div className="form-grid">
        <Field label="Free maintenance after handover (months)" hint="Usually 12. Starts on the handover date — the lift then shows in Service & AMC as free service until it ends"><input type="number" min="0" value={freeMonthsOf({ proposal: f.x })} onChange={(e) => setX('freeMonths', e.target.value === '' ? '' : Number(e.target.value))} /></Field>
        <Field label="Warranty & maintenance (one per line)"><textarea rows={2} placeholder="Each warranty point on its own line (free maintenance is added from the months above)" value={(f.x.warranty || []).filter((w) => !/free\s*(maintenance|service)/i.test(w)).join('\n')} onChange={(e) => { const lines = e.target.value.split('\n'); setF((st) => ({ ...st, x: { ...st.x, warranty: lines, freeMonths: st.x.freeMonths ?? freeMonthsOf({ proposal: st.x }) } })); }} /></Field>
        <Field label="Our scope (one per line)"><textarea rows={3} placeholder="What DeeCee will do, one point per line" value={(f.x.ourScope || []).join('\n')} onChange={(e) => setX('ourScope', e.target.value.split('\n'))} /></Field>
        <Field label="Important terms & conditions (one per line)" span={2}><textarea rows={5} placeholder="Each term on its own line" value={(f.x.terms || []).join('\n')} onChange={(e) => setX('terms', e.target.value.split('\n'))} /></Field>
      </div>
    </>,
  ];

  // quick quotation: after a preset is picked, client, site, floors, shaft and price on one screen
  const quickView = (
    <>
      <Note tone="blue"><b>Quick quotation{f.presetName ? ` — ${f.presetName}` : ''}.</b> The lift, car, doors and terms come from the preset. Fill the rest here, or press <i>All details</i> to check every step.</Note>
      {steps[0]}
      <h4 className="section-title">Lift</h4>
      <div className="form-grid four">
        <Field label="No. of lifts"><input type="number" min="1" {...bx('lifts')} placeholder="How many lifts" /></Field>
        {floorsField}
        <Field label="Stops"><input type="number" value={f.x.stops ?? ''} readOnly /></Field>
      </div>
      {shaftFields}
      <h4 className="section-title">Price — amounts before GST</h4>
      {priceFields}
    </>
  );
  return (
    <Modal title={revise ? `Revise quotation → ${nextRevRef(p)}` : editing ? `Quotation ${p.quote?.refNo || p.quoteNo}` : 'New client & quotation'} wide onClose={onClose}
      footer={<>
        {quick ? <button className="btn ghost" onClick={() => { setQuick(false); setStep(0); }}>All details</button> : <span className="muted small">Step {step + 1} of {STEPS.length}</span>}
        <span className="spacer" />
        {!quick && step > 0 && <button className="btn ghost" onClick={() => setStep(step - 1)}>← Back</button>}
        {!quick && step < STEPS.length - 1 && <button className={'btn' + (editing ? ' ghost' : '')} onClick={() => setStep(step + 1)}>Next →</button>}
        {!locked && (editing || quick || step === STEPS.length - 1) && <button className="btn" disabled={busy} onClick={save}>{busy ? 'Saving…' : orderEdit ? 'Save order changes' : revise ? `Save as ${nextRevRef(p)}` : editing ? 'Save changes (same ref)' : 'Create client tab & quotation'}</button>}
      </>}>
      {draft && <Note tone="amber"><b>Unsaved work found.</b> {editing ? 'Changes to this quotation' : 'A quotation'}{draft.f?.name ? ` for ${draft.f.clientCompany || draft.f.name}` : ''} was left without saving on {new Date(draft.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.
        <div className="row gap" style={{ marginTop: 8 }}><button className="btn sm" onClick={() => { setF(draft.f); setStep(Math.min(draft.step || 0, STEPS.length - 1)); setDraft(null); }}>Continue where I left</button><button className="btn sm ghost" onClick={() => { dropDraft(); setDraft(null); }}>Discard it</button></div></Note>}
      {savePreset && <SavePreset x={f.x} items={f.items} gstRate={f.gstRate} onClose={() => setSavePreset(false)} />}
      {!quick && <div className="wizard-steps">
        {STEPS.map((s, i) => <button key={s} className={i === step ? 'on' : i < step ? 'done' : ''} onClick={() => setStep(i)}><span>{i + 1}</span>{s}</button>)}
      </div>}
      {locked && <Note tone="blue">The order is confirmed, so this quotation is locked. You can still view and print it. To change what the client asked for, use “Change order details” on the client tab.</Note>}
      {orderEdit && <Note tone="amber">Changing a confirmed order. Every change is recorded on the client tab, with the earlier details kept, and the teams are told. <b>The order value and GST don't change here</b> — close this and use “Edit order value” on the Quotation card (or “Order value & terms” at the top), or a change order for extra work.
        <Field label="Why is it changing?"><input value={f.changeReason || ''} onChange={(e) => setF((s) => ({ ...s, changeReason: e.target.value }))} placeholder="e.g. client wants glass door instead of SS" /></Field></Note>}
      {revise && step === STEPS.length - 1 && <RevisionPreview diff={orderDiff(p, { proposal: f.x, quote: { items: f.items, gstRate: f.gstRate, discount: f.discount }, siteAddress: f.siteAddress, siteCity: f.siteCity, contactPerson: f.contactPerson, contactPhone: f.contactPhone })} from={p.quote?.refNo || p.quoteNo} to={nextRevRef(p)} />}
      {revise && <Note tone="blue">Change what the client asked for. Saving creates <b>{nextRevRef(p)}</b> dated today. The current version <b>{p.quote?.refNo || p.quoteNo}</b> stays saved and can still be printed.</Note>}
      <fieldset className="plain" disabled={locked}>{quick ? quickView : steps[step]}</fieldset>
    </Modal>
  );
}

// what is different between two versions of a quotation
export function DiffList({ diff }) {
  if (!diff.length) return <p className="muted small">Nothing has changed.</p>;
  return (
    <table className="mini-table diff-table"><thead><tr><th>What</th><th>Before</th><th>Now</th></tr></thead><tbody>
      {diff.map((d, i) => <tr key={i}><td><b>{d.label}</b></td><td className="muted">{d.from}</td><td>{d.to}</td></tr>)}
    </tbody></table>
  );
}
function RevisionPreview({ diff, from, to }) {
  return <Note tone={diff.length ? 'amber' : 'red'}><b>{diff.length ? `What changes from ${from} to ${to}` : `Nothing changed yet — ${to} would be the same as ${from}`}</b>{diff.length > 0 && <DiffList diff={diff} />}</Note>;
}

function Checks({ list, value = {}, onChange }) {
  const extra = Object.keys(value).filter((k) => !list.includes(k));
  const [add, setAdd] = useState('');
  return (
    <div className="checks two">
      {[...list, ...extra].map((item) => (
        <label key={item} className={'check' + (value[item] === false ? ' struck' : '')}>
          <input type="checkbox" checked={value[item] !== false} onChange={(e) => onChange({ ...value, [item]: e.target.checked })} /> {item}
        </label>
      ))}
      <div className="row gap"><input value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Add another item" /><button className="btn ghost sm" onClick={() => { if (add.trim()) { onChange({ ...value, [add.trim()]: true }); setAdd(''); } }}>Add</button></div>
    </div>
  );
}
