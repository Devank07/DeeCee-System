// Material without stock-keeping: Installation says "site ready — send material" → Material team: Procuring → Ready → Dispatched → Delivered.
import React, { useState } from 'react';
import { Card, Badge, Modal, Field, act, useSettings, PrintDoc, Note } from '../ui';
import { addDoc, updateDoc, nextNumber, postActivity, me } from '../data';
import { fmtDate, fmtDateTime, today, addDays, num } from '../utils';
import { hasAny, isAdminU } from '../roles';
import { t } from '../i18n';
import { DISPATCH_LINES, matKey, matOf, matStatus, sent, siteWorkDone, phaseDone } from '../installPlan';

export const MATERIAL_FLOW = ['Pending', 'Requested', 'Procuring', 'Ready to dispatch', 'Dispatched', 'Delivered'];

const PH = (phase) => (phase === 2 ? 'Dispatch 2 (cabin and the rest)' : 'Dispatch 1 (door frames, motor, guide rails)');

export async function requestMaterial(p, { neededBy, note }, phase = 1) {
  const k = matKey(phase);
  const m = p[k] || {};
  const status = ['Dispatched', 'Delivered', 'Procuring', 'Ready to dispatch'].includes(m.status) ? m.status : 'Requested';
  await updateDoc('projects', p.id, { [k]: { ...m, status, requested: true, requestedAt: Date.now(), requestedBy: me()?.name || '', neededBy: neededBy || '', requestNote: note || '' } }, p.code);
  await postActivity({ projectId: p.id, clientId: p.clientId, text: `Material requested — ${PH(phase)}${neededBy ? ', needed by ' + fmtDate(neededBy) : ''}.${note ? ' ' + note : ''}`, visibleToClient: false, teamId: p.teamId || null, kind: 'material' });
}

export async function markDelivered(p, dispatches = [], phase = 1) {
  const k = matKey(phase);
  await updateDoc('projects', p.id, { [k]: { ...(p[k] || {}), status: 'Delivered', deliveredAt: Date.now(), deliveredBy: me()?.name || '' } }, p.code);
  await Promise.all(dispatches.filter((d) => d.status !== 'Delivered' && (d.phase || 1) === phase).map((d) => updateDoc('dispatches', d.id, { status: 'Delivered', deliveredAt: Date.now() }, d.number).catch(() => {})));
  await postActivity({ projectId: p.id, clientId: p.clientId, text: `Material received at site — ${PH(phase)}.`, visibleToClient: true, teamId: p.teamId || null, kind: 'material' });
}

/* Fields shown in the site-ready form */
export function MaterialRequestFields({ value, onChange }) {
  return (
    <div className="mat-req">
      <label className="check strong"><input type="checkbox" checked={value.on} onChange={(e) => onChange({ ...value, on: e.target.checked })} /> {t('Request material dispatch now')}</label>
      {value.on && (
        <div className="form-grid">
          <Field label={t('Material needed at site by')}><input type="date" value={value.neededBy} onChange={(e) => onChange({ ...value, neededBy: e.target.value })} /></Field>
          <Field label={t('Note for material team (optional)')}><input value={value.note} onChange={(e) => onChange({ ...value, note: e.target.value })} placeholder={t('Anything the material team should know about delivery')} /></Field>
        </div>
      )}
    </div>
  );
}

function RequestModal({ p, phase = 1, onClose }) {
  const [v, setV] = useState({ on: true, neededBy: addDays(today(), 7), note: '' });
  return (
    <Modal title={t('Request material') + ' — ' + t(phase === 2 ? 'Dispatch 2' : 'Dispatch 1')} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>{t('Cancel')}</button><button className="btn" onClick={() => act(() => requestMaterial(p, v, phase), 'Material requested — Material team informed').then(onClose)}>{t('Send request')}</button></>}>
      <p className="muted small">{p.clientName} · {p.siteAddress}</p>
      <div className="form-grid">
        <Field label={t('Material needed at site by')}><input type="date" value={v.neededBy} onChange={(e) => setV({ ...v, neededBy: e.target.value })} /></Field>
        <Field label={t('Note for material team (optional)')}><input value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

/* Dispatch with a typed list — no stock needed */
export function SimpleDispatch({ p, phase = 1, onClose }) {
  const company = useSettings();
  const [f, setF] = useState({ date: today(), vehicle: '', driver: '', lines: defaultLines(p, phase), notes: '' });
  const [print, setPrint] = useState(null);
  const gateOk = phase === 2 ? sent(p, 1) : p.advance?.confirmed && p.site?.status === 'Ready';
  const sw = siteWorkDone(p);
  const k = matKey(phase);
  const items = f.lines.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const m = l.match(/^(.*?)(?:\s*[×x*]\s*(\d+(?:\.\d+)?))?\s*$/i); return { name: (m?.[1] || l).trim(), qty: m?.[2] ? num(m[2]) : 1 }; });
  const save = async () => {
    if (!gateOk && !isAdminU(me())) return act(async () => { throw new Error(phase === 2 ? 'Dispatch 2 unlocks after dispatch 1' : 'Dispatch unlocks after the advance is received and the site is marked ready'); });
    let doc = null;
    await act(async () => {
      const number = await nextNumber('DSP');
      doc = { phase, projectId: p.id, clientId: p.clientId, date: f.date, vehicle: f.vehicle, driver: f.driver, notes: f.notes, items, number, projectCode: p.code, clientName: p.clientName, siteAddress: p.siteAddress, status: 'Dispatched', address: p.siteAddress, phone: p.contactPhone };
      await addDoc('dispatches', doc, number);
      await updateDoc('projects', p.id, { [k]: { ...(p[k] || {}), status: 'Dispatched', at: Date.now(), by: me()?.name || '', challan: number, dispatchedOn: f.date } }, p.code);
      await postActivity({ projectId: p.id, clientId: p.clientId, text: `${phase === 2 ? 'Dispatch 2' : 'Dispatch 1'} — material sent to site (${number})${f.vehicle ? ' · Vehicle ' + f.vehicle : ''}${f.driver ? ' · ' + f.driver : ''}.${items.length ? ' ' + items.map((i) => `${i.name} × ${i.qty}`).join(', ') : ''}`, visibleToClient: true, teamId: p.teamId || null, kind: 'material' });
    }, 'Dispatched — site team and client informed');
    setPrint(doc);
  };
  if (print) return <PrintDoc kind="Delivery Challan" doc={print} company={company} onClose={onClose} />;
  return (
    <Modal title={`${phase === 2 ? 'Dispatch 2' : 'Dispatch 1'} — ${p.clientName}`} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Dispatch & make challan</button></>}>
      {!gateOk && <Note tone="red">{phase === 2 ? 'Dispatch 1 is not sent yet. ' : <>{!p.advance?.confirmed ? 'Advance not confirmed. ' : ''}{p.site?.status !== 'Ready' ? 'Site not marked ready. ' : ''}</>}Only the Admin can dispatch now.</Note>}
      {phase === 2 && !sw.all && <Note tone="amber"><b>Client & civil work not finished</b> ({sw.count} of {sw.total} checked) — pending: {sw.pending.join(', ')}. You can still dispatch.</Note>}
      {phase === 2 && !phaseDone(p, 1) && <Note tone="amber">Stages 1–4 are not all ticked yet.</Note>}
      <div className="form-grid">
        <Field label="Dispatch date"><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Vehicle no."><input value={f.vehicle} onChange={(e) => setF({ ...f, vehicle: e.target.value })} /></Field>
        <Field label="Driver / transporter & phone" span={2}><input value={f.driver} onChange={(e) => setF({ ...f, driver: e.target.value })} /></Field>
        <Field label="What is being sent (one per line, “× qty” optional)" span={2} hint="Printed on the delivery challan. Leave as is for a full lift set."><textarea rows={6} value={f.lines} onChange={(e) => setF({ ...f, lines: e.target.value })} /></Field>
        <Field label="Notes" span={2}><input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      </div>
      <p className="muted small">Deliver to: {p.siteAddress} · Site team: {p.teamName || 'not assigned'} · Contact: {p.contactPhone || '—'}</p>
    </Modal>
  );
}
function defaultLines(p, phase = 1) {
  const n = num(p.proposal?.lifts || p.lifts) || 1;
  return DISPATCH_LINES[phase](n).join('\n');
}

/* Material card on the client tab: dispatch 1 and dispatch 2 */
export function MaterialCard({ p, user, adv, siteReady, dispatches, pos, setModal, lock }) {
  const sw = siteWorkDone(p);
  return (
    <Card title={<>Material <Badge tone={sent(p, 2) ? 'green' : sent(p, 1) ? 'blue' : matStatus(p, 1) === 'Requested' ? 'amber' : undefined}>{sent(p, 2) ? 'Both dispatches sent' : sent(p, 1) ? 'Dispatch 1 sent' : matStatus(p, 1)}</Badge></>}
      className={[matStatus(p, 1), matStatus(p, 2)].includes('Requested') && hasAny(user, 'stores') ? 'attn-card' : ''}>
      <PhaseBlock phase={1} p={p} user={user} gate={adv && siteReady} gateText={<>{!adv && <Badge tone="red">advance received</Badge>} {!siteReady && <Badge tone="red">site ready (Installation team)</Badge>}</>} dispatches={dispatches} setModal={setModal} lock={lock} />
      <PhaseBlock phase={2} p={p} user={user} gate={sent(p, 1)} gateText={<Badge tone="red">dispatch 1 sent</Badge>} warn={sent(p, 1) && !sw.all ? `Client & civil work: ${sw.count} of ${sw.total} checked — pending ${sw.pending.join(', ')}` : ''} dispatches={dispatches} setModal={setModal} lock={lock} />
      {pos.length > 0 && <ul className="list">{pos.map((x) => <li key={x.id}><div><b>{x.number}</b> <span className="muted small">PO · {x.vendorName}</span></div><Badge>{x.status}</Badge></li>)}</ul>}
    </Card>
  );
}

function PhaseBlock({ phase, p, user, gate, gateText, warn, dispatches, setModal, lock }) {
  const company = useSettings();
  const [req, setReq] = useState(false);
  const [disp, setDisp] = useState(false);
  const k = matKey(phase);
  const m = matOf(p, phase);
  const status = matStatus(p, phase);
  const dispatched = sent(p, phase);
  const stores = hasAny(user, 'stores');
  const mine = dispatches.filter((d) => (d.phase || 1) === phase || (phase === 1 && !d.phase));
  const legacy = phase === 2 && dispatched && !p.material2;
  const setStatus = (st) => act(async () => {
    await updateDoc('projects', p.id, { [k]: { ...m, status: st, at: Date.now(), by: me()?.name || '' } }, p.code);
    await postActivity({ projectId: p.id, clientId: p.clientId, text: `${phase === 2 ? 'Dispatch 2' : 'Dispatch 1'}: ${st === 'Procuring' ? 'material is being arranged' : st === 'Ready to dispatch' ? 'material is packed and ready to dispatch' : st}.`, visibleToClient: true, teamId: p.teamId || null, kind: 'material' });
  }, 'Material status updated');
  return (
    <div className="mat-phase">
      <div className="row between wrap">
        <b>{phase === 2 ? 'Dispatch 2 — cabin and the rest' : 'Dispatch 1 — door frames, motor, guide rails'} <Badge tone={status === 'Requested' ? 'amber' : dispatched ? 'green' : undefined}>{status}</Badge></b>
        <span className="row gap wrap">
          {hasAny(user, 'projects') && !m.requested && !dispatched && <button className="btn ghost sm" onClick={() => setReq(true)}>Request material</button>}
          {stores && !dispatched && status !== 'Procuring' && <button className="btn ghost sm" onClick={() => setStatus('Procuring')}>Procuring</button>}
          {stores && !dispatched && status !== 'Ready to dispatch' && <button className="btn ghost sm" onClick={() => setStatus('Ready to dispatch')}>Ready to dispatch</button>}
          {stores && !dispatched && <button className="btn sm" disabled={!!lock(gate, 'x')} onClick={() => (company.useStock ? setModal({ t: 'dispatch', phase }) : setDisp(true))}>Dispatch to site</button>}
          {status === 'Dispatched' && !legacy && hasAny(user, 'stores', 'projects') && <button className="btn ghost sm" onClick={() => act(() => markDelivered(p, dispatches, phase), 'Marked delivered')}>Mark delivered</button>}
        </span>
      </div>
      {legacy ? <p className="muted small">Sent together with dispatch 1 (before the two-dispatch system).</p> : <>
        <ol className="mat-flow">{MATERIAL_FLOW.slice(1).map((s) => <li key={s} className={MATERIAL_FLOW.indexOf(s) <= MATERIAL_FLOW.indexOf(status) ? 'on' : ''}><span />{s}</li>)}</ol>
        {m.requested && <div className="mat-reqbox small"><b>Requested</b> by {m.requestedBy || 'Installation'} · {fmtDateTime(m.requestedAt)}{m.neededBy && <> · needed by <b className={m.neededBy < today() && !dispatched ? 'danger-text' : ''}>{fmtDate(m.neededBy)}</b></>}{m.requestNote && <div>{m.requestNote}</div>}</div>}
        {!dispatched && !gate && <div className="gate small">Unlocks when: {gateText}</div>}
        {!dispatched && warn && <div className="small" style={{ color: 'var(--amber)' }}>{warn}</div>}
        {m.dispatchedOn && <p className="small">Dispatched {fmtDate(m.dispatchedOn)}{m.challan ? ' · challan ' + m.challan : ''}{m.deliveredAt ? ` · received at site ${fmtDateTime(m.deliveredAt)}${m.deliveredBy ? ' by ' + m.deliveredBy : ''}` : ''}</p>}
        {mine.length > 0 && <ul className="list">{mine.map((x) => <li key={x.id}><div><b>{x.number}</b> <span className="muted small">Challan · {fmtDate(x.date)}{x.vehicle ? ' · ' + x.vehicle : ''}</span><div className="muted small">{(x.items || []).map((i) => `${i.name} × ${i.qty}`).join(', ')}</div></div><span className="row gap"><Badge>{x.status}</Badge><button className="btn ghost sm" onClick={() => setModal({ t: 'challan', doc: x })}>Challan</button></span></li>)}</ul>}
      </>}
      {req && <RequestModal p={p} phase={phase} onClose={() => setReq(false)} />}
      {disp && <SimpleDispatch p={p} phase={phase} onClose={() => setDisp(false)} />}
    </div>
  );
}

export { RequestModal };
