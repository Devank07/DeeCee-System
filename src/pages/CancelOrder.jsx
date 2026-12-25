// Cancel an order (or put it back): asks why, shows everything linked to it and closes what this person is allowed to close.
import React, { useState } from 'react';
import { useCol, Modal, Field, Note, act } from '../ui';
import { updateDoc, deleteDoc, postActivity, me } from '../data';
import { inr, fmtDate, num, today } from '../utils';
import { hasAny, isAdminU } from '../roles';

export const CANCEL_REASONS = ['Client cancelled the project', 'Client chose another company', 'Price / budget', 'Site or building not ready for a long time', 'Payment not received', 'Duplicate order entered by mistake', 'Other'];
export const canCancelOrder = (user) => isAdminU(user) || hasAny(user, 'sales', 'accounts', 'projects');

export function CancelOrder({ p, user, visits, received, onClose }) {
  const money = isAdminU(user) || hasAny(user, 'sales', 'accounts');
  const invAll = useCol('invoices', [['projectId', '==', p.id]], money);
  const tasks = useCol('tasks', [['projectId', '==', p.id]]).filter((x) => !x.cancelled && !['Done', 'Closed'].includes(x.status));
  const amcs = useCol('amcs', [['projectId', '==', p.id]]).filter((a) => a.status === 'Active');
  const jobs = visits.filter((v) => v.status === 'Scheduled');
  const openInv = invAll.filter((i) => i.status !== 'Cancelled' && num(i.total) - num(i.paid) >= 1);
  const unpaidInv = openInv.filter((i) => !num(i.paid));
  const partInv = openInv.filter((i) => num(i.paid) > 0);
  const canInv = isAdminU(user) || hasAny(user, 'accounts', 'service');
  const [f, setF] = useState({ reason: '', note: '', jobs: true, tasks: true, amcs: true, inv: canInv });
  const tick = (k) => (e) => setF({ ...f, [k]: e.target.checked });
  const save = () => act(async () => {
    if (!f.reason) throw new Error('Choose why the order is cancelled');
    if (f.reason === 'Other' && !f.note.trim()) throw new Error('Write the reason');
    const why = f.reason === 'Other' ? f.note.trim() : f.reason + (f.note.trim() ? ' — ' + f.note.trim() : '');
    const done = [];
    if (f.jobs) for (const v of jobs) { await deleteDoc('visits', v.id, v.title || v.type); } if (f.jobs && jobs.length) done.push(`${jobs.length} planned job(s) removed`);
    if (f.tasks) for (const x of tasks) { await updateDoc('tasks', x.id, { status: 'Closed', cancelled: true, closedAt: Date.now(), closedBy: me()?.name || '', history: [...(x.history || []), { at: Date.now(), by: me()?.name || '', text: 'Cancelled — the order was cancelled' }] }, x.number || x.title); } if (f.tasks && tasks.length) done.push(`${tasks.length} ticket(s) closed`);
    if (f.amcs) for (const a of amcs) { await updateDoc('amcs', a.id, { status: 'Cancelled', cancelReason: 'Order cancelled: ' + why, cancelledAt: Date.now() }, a.number); } if (f.amcs && amcs.length) done.push(`${amcs.length} AMC / free service cancelled`);
    if (f.inv && canInv) for (const i of unpaidInv) { await updateDoc('invoices', i.id, { status: 'Cancelled', cancelReason: 'Order cancelled: ' + why, cancelledAt: Date.now() }, i.number); } if (f.inv && canInv && unpaidInv.length) done.push(`${unpaidInv.length} unpaid invoice(s) cancelled`);
    await updateDoc('projects', p.id, { status: 'Cancelled', cancel: { reason: why, at: Date.now(), by: me()?.name || '', prevStatus: p.status, received: received || 0 } }, p.code || p.clientName);
    await postActivity({ projectId: p.id, clientId: p.clientId, text: `Order cancelled by ${me()?.name || ''}: ${why}.${done.length ? ' ' + done.join(', ') + '.' : ''}${received ? ` ${inr(received)} had been received — refund or adjust with Accounts.` : ''}` });
  }, 'Order cancelled').then(onClose);
  const row = (k, n, label, sub) => n > 0 && <label className="check-row"><input type="checkbox" checked={f[k]} onChange={tick(k)} /> <span><b>{label}</b>{sub && <span className="muted small"> — {sub}</span>}</span></label>;
  return (
    <Modal title={'Cancel order — ' + p.clientName} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Keep the order</button><button className="btn danger-btn" onClick={save}>Cancel this order</button></>}>
      <div className="form-grid">
        <Field label="Why is it cancelled? *"><select value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })}><option value="">— choose —</option>{CANCEL_REASONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
        <Field label={f.reason === 'Other' ? 'Reason *' : 'Note (optional)'} span={2}><textarea rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="What the client said, who decided, anything to remember" /></Field>
      </div>
      {received > 0 && <Note tone="amber"><b>{inr(received)} has already been received</b> on this order. It stays recorded — decide with Accounts whether to refund it or adjust it against another order.</Note>}
      {(jobs.length + tasks.length + amcs.length + (canInv ? unpaidInv.length : 0)) > 0 && <>
        <h4 className="section-title">Also close</h4>
        {row('jobs', jobs.length, `${jobs.length} planned site job${jobs.length > 1 ? 's' : ''}`, jobs.slice(0, 3).map((v) => `${v.type.replace(' / Complaint', '')} ${fmtDate(v.date)}`).join(', '))}
        {row('tasks', tasks.length, `${tasks.length} open ticket${tasks.length > 1 ? 's' : ''}`, tasks.slice(0, 3).map((x) => x.title).join(', '))}
        {row('amcs', amcs.length, `${amcs.length} AMC / free service`, amcs.map((a) => a.number || a.type).join(', '))}
        {canInv && row('inv', unpaidInv.length, `${unpaidInv.length} unpaid invoice${unpaidInv.length > 1 ? 's' : ''}`, unpaidInv.map((i) => `${i.number} ${inr(i.total)}`).join(', '))}
      </>}
      {!canInv && money && unpaidInv.length > 0 && <Note tone="blue">{unpaidInv.length} unpaid invoice{unpaidInv.length > 1 ? 's' : ''} ({unpaidInv.map((i) => i.number).join(', ')}) — Accounts needs to cancel {unpaidInv.length > 1 ? 'them' : 'it'} in Billing.</Note>}
      {!money && <Note tone="blue">If invoices were raised for this order, Accounts needs to cancel them in Billing.</Note>}
      {partInv.length > 0 && <Note tone="blue">{partInv.map((i) => i.number).join(', ')} {partInv.length > 1 ? 'are' : 'is'} partly paid, so {partInv.length > 1 ? 'they are' : 'it is'} not cancelled here — Accounts should settle {partInv.length > 1 ? 'them' : 'it'}.</Note>}
      <p className="muted small">The order moves to Orders → Cancelled. Nothing is deleted: it can be put back later from the order page.</p>
    </Modal>
  );
}

export function RestoreOrder({ p, onClose }) {
  const [note, setNote] = useState('');
  const back = p.cancel?.prevStatus && p.cancel.prevStatus !== 'Cancelled' ? p.cancel.prevStatus : 'Order';
  const save = () => act(async () => {
    await updateDoc('projects', p.id, { status: back, cancel: { ...(p.cancel || {}), restoredAt: Date.now(), restoredBy: me()?.name || '' } }, p.code || p.clientName);
    await postActivity({ projectId: p.id, clientId: p.clientId, text: `Order put back (${back}) by ${me()?.name || ''}${note.trim() ? ': ' + note.trim() : ''}. Jobs, tickets and invoices closed at cancellation stay closed — plan them again if needed.` });
  }, 'Order put back').then(onClose);
  return (
    <Modal title={'Put back order — ' + p.clientName} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Put back as {back}</button></>}>
      <p className="small">Cancelled on {fmtDate(p.cancel?.at || today())}{p.cancel?.by ? ' by ' + p.cancel.by : ''}{p.cancel?.reason ? ': ' + p.cancel.reason : ''}.</p>
      <Field label="Note (optional)"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. client confirmed again on call" /></Field>
      <p className="muted small">Jobs, tickets, AMCs and invoices that were closed when it was cancelled are not reopened — plan them again if needed.</p>
    </Modal>
  );
}
