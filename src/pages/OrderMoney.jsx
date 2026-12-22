import { orderGstOf, orderValueEx } from '../workflow';
import { hasAny } from '../roles';
import React, { useState } from 'react';
import { addDoc, updateDoc, deleteDoc, setDoc, getOne, me, nextNumber, postActivity } from '../data';
import { useCol, useDoc, Card, Modal, Field, Select, useForm, act, Badge, PrintFrame, useSettings, Note, Empty } from '../ui';
import { inr, fmtDate, today, num, sum, titled, pct } from '../utils';
import { Letterhead } from './HandoverPack';

/* ================= CHANGE ORDERS =================
   Extra work the client asks for after the order (a different door, an extra stop, civil work…).
   Draft → Sent (client sees it in the portal) → Approved → added to the order value as its own payment stage. */

const exGst = (amount, rate) => num(amount) / (1 + num(rate ?? 18) / 100);
const CO_TONE = { Draft: 'grey', Sent: 'blue', Approved: 'green', Rejected: 'red' };
export const coTotal = (c) => Math.round(sum(c.items || [], 'amount') * (1 + num(c.gstRate) / 100));
const coBase = (c) => Math.round(sum(c.items || [], 'amount'));

// add an approved change order to the order: value goes up, and it becomes its own payment stage
export async function applyChangeOrder(co) {
  const fresh = await getOne('changeOrders', co.id);
  if (!fresh || fresh.applied || fresh.status !== 'Approved') return false; // already done (maybe by someone else)
  const p = await getOne('projects', co.projectId);
  if (!p) throw new Error('Order not found');
  const total = coTotal(fresh);
  const value = num(p.contractValue) + total;
  await updateDoc('projects', p.id, {
    contractValue: value,
    milestones: [...(p.milestones || []), { name: `Extra work ${fresh.number}`, percent: Math.round((total / (value || 1)) * 100), amount: total, changeOrderId: fresh.id }],
  }, p.code);
  await updateDoc('changeOrders', fresh.id, { applied: true, appliedAt: Date.now(), appliedBy: me()?.name || '' }, fresh.number);
  await postActivity({ projectId: p.id, clientId: p.clientId, text: `Extra work ${fresh.number} (${fresh.title}) added to your order: ${inr(total)}. New order value ${inr(value)}.`, visibleToClient: true, kind: 'billing' });
  return true;
}

export function ChangeOrders({ p, user, canEdit }) {
  const rows = useCol('changeOrders', [['projectId', '==', p.id]]);
  const [form, setForm] = useState(null);
  const [print, setPrint] = useState(null);
  const approved = rows.filter((c) => c.status === 'Approved');
  const send = (c) => act(async () => {
    await updateDoc('changeOrders', c.id, { status: 'Sent', sentAt: Date.now() }, c.number);
    await postActivity({ projectId: p.id, clientId: p.clientId, text: `Extra work ${c.number} sent for your approval: ${c.title} — ${inr(coTotal(c))}. Please approve it in the app.`, visibleToClient: true, kind: 'billing' });
  }, 'Sent — the client can approve it in their app');
  const approve = (c) => act(async () => {
    await updateDoc('changeOrders', c.id, { status: 'Approved', decidedAt: Date.now(), decidedBy: (me()?.name || '') + ' (office)' }, c.number);
    await applyChangeOrder({ ...c, status: 'Approved' });
  }, 'Approved and added to the order value');
  return (
    <Card title={<>Extra work / change orders {rows.length > 0 && <Badge>{rows.length}</Badge>}</>} actions={canEdit && <button className="btn ghost sm" onClick={() => setForm({})}>+ Change order</button>}>
      {rows.length === 0 ? <p className="muted small">When the client asks for something not in the quotation, make a change order. Once approved, it is added to the order value as its own payment stage.</p> : (
        <ul className="list co-list">{[...rows].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).map((c) => (
          <li key={c.id}>
            <div className="grow">
              <div><b>{c.number}</b> <Badge tone={CO_TONE[c.status]}>{c.status}{c.status === 'Approved' && !c.applied ? ' — not added yet' : ''}</Badge></div>
              <div>{c.title} · <b>{inr(coTotal(c))}</b> <span className="muted small">incl. GST</span></div>
              {c.decidedBy && <div className="muted small">{c.status} by {c.decidedBy}{c.decidedAt ? ' · ' + fmtDate(c.decidedAt) : ''}{c.clientReply ? ' — “' + c.clientReply + '”' : ''}</div>}
            </div>
            <div className="row gap wrap">
              <button className="btn ghost sm" onClick={() => setPrint(c)}>PDF</button>
              {canEdit && c.status === 'Draft' && <><button className="btn ghost sm" onClick={() => setForm(c)}>Edit</button><button className="btn sm" onClick={() => send(c)}>Send to client</button></>}
              {canEdit && ['Draft', 'Sent'].includes(c.status) && <button className="btn ghost sm" onClick={() => approve(c)} title="Client agreed on call / in writing">Mark approved</button>}
              {canEdit && c.status === 'Approved' && !c.applied && <button className="btn sm" onClick={() => act(() => applyChangeOrder(c), 'Added to the order value')}>Add to order value</button>}
              {canEdit && c.status === 'Draft' && <button className="btn ghost sm danger" onClick={() => act(() => deleteDoc('changeOrders', c.id, c.number), 'Deleted')}>Delete</button>}
            </div>
          </li>
        ))}</ul>
      )}
      {approved.length > 0 && <p className="muted small">Approved extra work: <b>{inr(sum(approved.map((c) => ({ v: coTotal(c) })), 'v'))}</b> (already in the order value)</p>}
      {form && <ChangeOrderForm p={p} initial={form} onClose={() => setForm(null)} />}
      {print && <ChangeOrderDoc co={print} p={p} onClose={() => setPrint(null)} />}
    </Card>
  );
}

function ChangeOrderForm({ p, initial, onClose }) {
  const { f, bind, setF } = useForm({ title: '', reason: '', gstRate: orderGstOf(p), items: [{ desc: '', amount: '' }], ...initial });
  const setItem = (i, k, v) => setF((s) => ({ ...s, items: s.items.map((x, j) => (j === i ? { ...x, [k]: v } : x)) }));
  const items = (f.items || []).filter((x) => x.desc.trim() || num(x.amount));
  const save = () => act(async () => {
    if (!f.title.trim()) throw new Error('Write what the extra work is');
    if (!items.length || items.some((x) => !x.desc.trim() || !num(x.amount))) throw new Error('Each line needs a description and an amount');
    const data = { title: f.title.trim(), reason: (f.reason || '').trim(), gstRate: num(f.gstRate), items: items.map((x) => ({ desc: x.desc.trim(), amount: num(x.amount) })) };
    if (f.id) return updateDoc('changeOrders', f.id, data, f.number);
    const number = await nextNumber('CO');
    await addDoc('changeOrders', { ...data, number, projectId: p.id, projectCode: p.code || '', clientId: p.clientId, clientName: p.clientName, status: 'Draft', applied: false }, number);
  }, f.id ? 'Saved' : 'Change order made — send it to the client').then(onClose);
  const base = sum(items.map((x) => ({ v: num(x.amount) })), 'v');
  return (
    <Modal title={f.id ? 'Edit ' + f.number : 'New change order'} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Save</button></>}>
      <div className="form-grid">
        <Field label="Extra work *" span={2}><input {...bind('title')} placeholder="What the client asked for, in a line" /></Field>
        <Field label="Why" span={2}><input {...bind('reason')} placeholder="Reason / who asked for it (optional)" /></Field>
      </div>
      <span className="field-label">Lines (amount without GST)</span>
      <div className="co-lines">{(f.items || []).map((x, i) => (
        <div key={i} className="co-line">
          <input value={x.desc} onChange={(e) => setItem(i, 'desc', e.target.value)} placeholder="Description of the item or work" />
          <input className="r" type="number" inputMode="decimal" value={x.amount} onChange={(e) => setItem(i, 'amount', e.target.value)} placeholder="Amount ₹" />
          {f.items.length > 1 && <button className="icon-btn" aria-label="Remove line" onClick={() => setF((s) => ({ ...s, items: s.items.filter((_, j) => j !== i) }))}>✕</button>}
        </div>
      ))}</div>
      <button className="link small" onClick={() => setF((s) => ({ ...s, items: [...s.items, { desc: '', amount: '' }] }))}>+ Add line</button>
      <div className="form-grid mt">
        <Field label="GST %"><input type="number" {...bind('gstRate')} /></Field>
        <Field label="Total with GST"><input readOnly value={inr(Math.round(base * (1 + num(f.gstRate) / 100)))} /></Field>
      </div>
    </Modal>
  );
}

export function ChangeOrderDoc({ co, p, onClose }) {
  const company = useSettings();
  const base = coBase(co), total = coTotal(co);
  return (
    <PrintFrame title={'Change order ' + co.number} fileName={`Change order ${co.number} ${titled(p?.clientTitle, co.clientName || '')}`} onClose={onClose}
      whatsapp={{ phone: p?.contactPhone, text: `Dear ${p?.contactPerson || co.clientName}, please find the extra work ${co.number} (${co.title}) for your approval: ${inr(total)} incl. GST. You can approve it in the DeeCee app. — ${company.name}` }}>
      <div className="print-area hp-doc">
        <Letterhead company={company} title="CHANGE ORDER" no={co.number} date={co.createdAt ? new Date(co.createdAt).toISOString().slice(0, 10) : today()} />
        <div className="pd-to"><div className="pd-small muted">To</div><b>{titled(p?.clientTitle, co.clientName)}</b>{p?.siteAddress && <div className="pd-small pre">{p.siteAddress}</div>}<div className="pd-small">Order: <b>{co.projectCode || p?.code}</b></div></div>
        <p className="hp-p"><b>Extra work:</b> {co.title}{co.reason ? <><br /><span className="pd-small">{co.reason}</span></> : null}</p>
        <table className="pd-table"><thead><tr><th style={{ width: '8%' }}>#</th><th>Description</th><th style={{ width: '24%', textAlign: 'right' }}>Amount (₹)</th></tr></thead><tbody>
          {(co.items || []).map((x, i) => <tr key={i}><td>{i + 1}</td><td>{x.desc}</td><td style={{ textAlign: 'right' }}>{inr(x.amount)}</td></tr>)}
          <tr><td /><td>Total before GST</td><td style={{ textAlign: 'right' }}>{inr(base)}</td></tr>
          <tr><td /><td>GST @ {pct(co.gstRate)}%</td><td style={{ textAlign: 'right' }}>{inr(total - base)}</td></tr>
          <tr><td /><td><b>Total</b></td><td style={{ textAlign: 'right' }}><b>{inr(total)}</b></td></tr>
        </tbody></table>
        <p className="hp-p small">This amount is in addition to the order value and will be billed as a separate payment stage after approval. All other terms of the order remain the same.</p>
        <div className="pd-sign"><div>Approved by client<br /><br /><br />{co.status === 'Approved' && co.decidedBy ? <b>{co.decidedBy} · {fmtDate(co.decidedAt)}</b> : 'Signature & date'}</div><div>For {company.name}<br />{company.signature ? <img src={company.signature} alt="" className="pd-sigimg" /> : <><br /><br /></>}<br />Authorised Signatory</div></div>
      </div>
    </PrintFrame>
  );
}

/* Client portal: approve or decline extra work */
export function ApproveChangeOrder({ co, user, onClose }) {
  const [reply, setReply] = useState('');
  const [doc, setDoc] = useState(false);
  const decide = (status) => act(async () => {
    if (status === 'Rejected' && !reply.trim()) throw new Error('Please tell us why, so we can call you');
    await updateDoc('changeOrders', co.id, { status, decidedAt: Date.now(), decidedBy: user.name || 'Client', clientReply: reply.trim() }, co.number);
  }, status === 'Approved' ? 'Approved — thank you' : 'Sent to our team').then(onClose);
  if (doc) return <ChangeOrderDoc co={co} onClose={() => setDoc(false)} />;
  const base = coBase(co), total = coTotal(co);
  return (
    <Modal title={'Extra work ' + co.number} onClose={onClose} footer={<><button className="btn ghost" onClick={() => decide('Rejected')}>Not agreed</button><button className="btn" onClick={() => decide('Approved')}>Approve {inr(total)}</button></>}>
      <p><b>{co.title}</b></p>
      {co.reason && <p className="muted small">{co.reason}</p>}
      <table className="mini-table"><tbody>
        {(co.items || []).map((x, i) => <tr key={i}><td>{x.desc}</td><td className="r">{inr(x.amount)}</td></tr>)}
        <tr><td>GST @ {pct(co.gstRate)}%</td><td className="r">{inr(total - base)}</td></tr>
        <tr><td><b>Total</b></td><td className="r"><b>{inr(total)}</b></td></tr>
      </tbody></table>
      <button className="link small" onClick={() => setDoc(true)}>See as PDF</button>
      <Field label="Message to our team"><textarea rows={2} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Optional when approving; please write if you do not agree" /></Field>
      <p className="muted small">On approval, this amount is added to your order value as a separate payment.</p>
    </Modal>
  );
}

/* ================= COSTS PER ORDER → real profit ================= */
export const COST_TYPES = ['Labour / installation', 'Transport', 'Site expenses', 'Civil / subcontract', 'Material (outside PO)', 'Commission', 'Other'];

export function OrderCosts({ p, canEdit }) {
  const costs0 = useCol('orderCosts', [['projectId', '==', p.id]]);
  const bills = useCol('expenses', [['projectId', '==', p.id]], hasAny(me(), 'accounts'));
  // bills entered in Billing → Money going out for this order count as its costs too
  const costs = [...costs0, ...bills.map((b) => ({ id: 'x' + b.id, category: b.category, amount: b.amount, date: b.date, paidTo: b.payee, note: 'From Money going out', fromBill: true }))];
  const pos = useCol('purchaseOrders', [['projectId', '==', p.id]]);
  const [form, setForm] = useState(false);
  const value = orderValueEx(p);
  const poCost = Math.round(sum(pos.filter((x) => x.status !== 'Cancelled').map((x) => ({ v: exGst(x.total, x.gstRate) })), 'v'));
  const other = sum(costs, 'amount');
  const cost = poCost + other;
  const profit = value - cost;
  const margin = value ? Math.round((profit / value) * 100) : 0;
  // planned cost (set while quoting) — only Sales and Accounts can see it
  const seePlan = hasAny(me(), 'sales', 'accounts');
  const plan0 = useDoc('costings', seePlan ? p.id : null);
  const plan = Number(plan0?.costing) || 0;
  const [editPlan, setEditPlan] = useState(null);
  const expProfit = value - plan, expMargin = value && plan ? Math.round((expProfit / value) * 100) : null;
  const used = plan ? Math.round((cost / plan) * 100) : null;
  const savePlan = () => act(async () => {
    await setDoc('costings', p.id, { costing: Math.round(num(editPlan) * 100000), quoted: value, projectId: p.id, clientName: p.clientName }, true, 'Costing');
    setEditPlan(null);
  }, 'Planned cost saved');
  return (
    <Card title="Cost & profit (internal)" actions={canEdit && <button className="btn ghost sm" onClick={() => setForm(true)}>+ Add cost</button>}>
      <div className="pay-sum cost-sum">
        <div><span>Order value (without GST)</span><b>{inr(value)}</b></div>
        {seePlan && <div><span>Planned cost {editPlan === null && <button className="link small" onClick={() => setEditPlan(plan ? String(plan / 100000) : '')}>{plan ? 'Edit' : 'Add'}</button>}</span>
          {editPlan === null ? <b>{plan ? inr(plan) : '—'}</b> : <span className="row gap"><input className="mini r" type="number" step="0.01" value={editPlan} onChange={(e) => setEditPlan(e.target.value)} placeholder="lakh" autoFocus aria-label="Planned cost in lakh" /><span className="muted small">lakh</span><button className="btn sm" onClick={savePlan}>Save</button><button className="btn ghost sm" onClick={() => setEditPlan(null)}>Cancel</button></span>}
          {plan > 0 && <span className="small">Expected profit {inr(expProfit)} ({expMargin}%)</span>}</div>}
        <div><span>Spent so far</span><b className={plan && cost > plan ? 'danger-text' : ''}>{inr(cost)}</b>{used !== null && <span className="small">{used}% of planned cost · {cost > plan ? inr(cost - plan) + ' over' : inr(plan - cost) + ' left'}</span>}</div>
        <div><span>{cost ? 'Profit so far' : 'Profit'}</span>{cost ? <b className={profit < 0 ? 'danger-text' : 'ok-text'}>{inr(profit)} <span className="small">({margin}%)</span></b> : <b className="muted">No costs yet</b>}</div>
      </div>
      {plan > 0 && <div className={'cost-bar' + (cost > plan ? ' over' : used >= 90 ? ' near' : '')} role="img" aria-label={`${used}% of the planned cost spent`}><span style={{ width: Math.min(100, used) + '%' }} /></div>}
      {plan > 0 && cost > plan && <Note tone="red">Spending is {inr(cost - plan)} over the planned cost.</Note>}
      <table className="mini-table"><tbody>
        <tr><td>Material purchase orders ({pos.filter((x) => x.status !== 'Cancelled').length})</td><td className="r">{inr(poCost)}</td></tr>
        {[...costs].sort((a, b) => (b.date || '').localeCompare(a.date || '')).map((c) => (
          <tr key={c.id}><td><b>{c.category}</b>{c.paidTo ? ' · ' + c.paidTo : ''}<div className="muted small">{fmtDate(c.date)}{c.note ? ' · ' + c.note : ''}</div></td>
            <td className="r">{inr(c.amount)}{canEdit && !c.fromBill && <button className="icon-btn" aria-label="Delete cost" onClick={() => act(() => deleteDoc('orderCosts', c.id, c.category), 'Cost removed')}>✕</button>}</td></tr>
        ))}
      </tbody></table>
      {!costs.length && <p className="muted small">Add labour, transport, site and other expenses of this order to see its real profit. Material POs are counted on their own.</p>}
      {margin < 10 && cost > 0 && !(plan > 0 && cost > plan) && <Note tone="red">Margin is below 10% on this order.</Note>}
      {form && <CostForm p={p} onClose={() => setForm(false)} />}
    </Card>
  );
}

function CostForm({ p, onClose }) {
  const { f, bind } = useForm({ category: COST_TYPES[0], amount: '', date: today(), paidTo: '', note: '' });
  const save = () => act(async () => {
    if (!num(f.amount)) throw new Error('Enter the amount');
    await addDoc('orderCosts', { ...f, amount: num(f.amount), projectId: p.id, projectCode: p.code || '', clientName: p.clientName }, f.category);
  }, 'Cost added').then(onClose);
  return (
    <Modal title={'Add cost — ' + (p.code || p.clientName)} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Add</button></>}>
      <div className="form-grid">
        <Field label="Type"><Select options={COST_TYPES} placeholder={false} {...bind('category')} /></Field>
        <Field label="Amount (₹) *"><input type="number" inputMode="decimal" {...bind('amount')} placeholder="What was spent" /></Field>
        <Field label="Date"><input type="date" {...bind('date')} /></Field>
        <Field label="Paid to"><input {...bind('paidTo')} placeholder="Person or vendor" /></Field>
        <Field label="Note" span={2}><input {...bind('note')} placeholder="What it was for (optional)" /></Field>
      </div>
    </Modal>
  );
}
