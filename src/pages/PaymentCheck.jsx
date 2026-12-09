// Billing → Check payments: finds money entered twice, orders paid more than their value,
// and invoices that still show "due" although the money was received — and fixes them.
import React, { useMemo, useState } from 'react';
import { useCol, Card, Badge, Empty, act, go, Note } from '../ui';
import { updateDoc } from '../data';
import { inr, num, sum, fmtDate } from '../utils';
import { livePay, invoiceReceived, unlinkedMilestonePays, duplicatePairs } from '../payments';
import { RevokePayment } from './shared';

export function usePaymentProblems(enabled = true) {
  const projects = useCol('projects', [['status', 'in', ['Order', 'On Hold', 'Completed']]], enabled);
  const payments = useCol('payments', [], enabled);
  const invoices = useCol('invoices', [], enabled);
  return useMemo(() => {
    const live = payments.filter(livePay);
    const over = projects.map((p) => ({ p, got: sum(live.filter((x) => x.projectId === p.id), 'amount') }))
      .filter(({ p, got }) => num(p.contractValue) > 0 && got > num(p.contractValue) + 1);
    const dups = duplicatePairs(live);
    const wrongInv = invoices.filter((i) => i.status !== 'Cancelled').map((i) => ({ i, real: Math.min(invoiceReceived(i, live), num(i.total)) }))
      .filter(({ i, real }) => Math.abs(real - Math.min(num(i.paid), num(i.total))) > 1);
    return { over, dups, wrongInv, live, count: over.length + dups.length + wrongInv.length };
  }, [projects, payments, invoices]);
}

export default function PaymentCheck({ canWrite, admin }) {
  const { over, dups, wrongInv, live } = usePaymentProblems(true);
  const [rev, setRev] = useState(null);
  const msName = (pay, p) => (pay.milestone != null && p?.milestones?.[pay.milestone] ? p.milestones[pay.milestone].name : '');
  const fixInv = async ({ i, real }) => {
    await updateDoc('invoices', i.id, { paid: real }, i.number);
    // Admin also links the milestone payments to the invoice, so a later revoke updates it too
    if (admin) for (const x of unlinkedMilestonePays(i, live)) await updateDoc('payments', x.id, { invoiceId: i.id, invoiceNumber: i.number }, i.number).catch(() => {});
  };
  const PayLine = ({ x, p, flag }) => (
    <li className="pc-pay">
      <div className="grow">
        <b>{inr(x.amount)}</b> · {fmtDate(x.date)} · {x.mode}{x.ref ? ' · ' + x.ref : ''}{x.bank ? ' · ' + x.bank : ''}
        <div className="muted small">{[msName(x, p), x.invoiceNumber, x.createdByName ? 'entered by ' + x.createdByName : ''].filter(Boolean).join(' · ')}</div>
      </div>
      {flag && <Badge tone="red">{flag}</Badge>}
      {canWrite && <button className="btn ghost sm danger" onClick={() => setRev(x)}>Revoke</button>}
    </li>
  );
  const dupIds = new Set(dups.flatMap(([a, b]) => [a.id, b.id]));
  const nothing = !over.length && !dups.length && !wrongInv.length;
  return (<>
    <Note tone="blue">This page checks every payment and invoice. <b>Revoke</b> a payment that was entered by mistake or twice (it stays on record, crossed out, and stops counting). <b>Fix</b> updates an invoice to what was really received.</Note>
    {nothing && <Card><Empty icon="tasks" title="All payments match">No double entries, no order paid more than its value, and every invoice shows the right balance.</Empty></Card>}

    {over.length > 0 && (
      <Card title={<>Orders paid more than their value <Badge tone="red">{over.length}</Badge></>}>
        {over.map(({ p, got }) => (
          <div key={p.id} className="pc-block">
            <div className="row between wrap">
              <div><b className="link-like" onClick={() => go('orders/' + p.id)}>{p.clientName}</b> <span className="muted small">· {p.code} · {p.title}</span></div>
              <div className="small">Order value <b>{inr(p.contractValue)}</b> · received <b>{inr(got)}</b> · <span className="danger-text">extra {inr(got - num(p.contractValue))}</span></div>
            </div>
            <p className="muted small">If the order value is wrong (e.g. extra work was added), change it on the order. Otherwise revoke the entry that should not be there.</p>
            <ul className="list">{live.filter((x) => x.projectId === p.id).sort((a, b) => (a.date || '').localeCompare(b.date || '')).map((x) => <PayLine key={x.id} x={x} p={p} flag={dupIds.has(x.id) ? 'Entered twice?' : ''} />)}</ul>
          </div>
        ))}
      </Card>
    )}

    {dups.length > 0 && (
      <Card title={<>Same money entered twice? <Badge tone="red">{dups.length}</Badge></>}>
        <p className="muted small">Same order, same amount, and the same reference or within 10 days. If both are real payments, leave them.</p>
        {dups.map(([a, b]) => (
          <div key={a.id + b.id} className="pc-block">
            <div><b>{a.clientName}</b> <span className="muted small">· {a.projectCode || a.invoiceNumber || ''}</span></div>
            <ul className="list"><PayLine x={a} /><PayLine x={b} /></ul>
          </div>
        ))}
      </Card>
    )}

    {wrongInv.length > 0 && (
      <Card title={<>Invoices showing the wrong balance <Badge tone="amber">{wrongInv.length}</Badge></>}
        actions={canWrite && <button className="btn sm" onClick={() => act(async () => { for (const w of wrongInv) await fixInv(w); }, 'All invoices fixed')}>Fix all</button>}>
        <p className="muted small">Usually because the payment was recorded on the order stage before the invoice was raised, so the invoice never knew it was paid.</p>
        <ul className="list">{wrongInv.map((w) => (
          <li key={w.i.id}>
            <div className="grow"><b className="link-like" onClick={() => go('billing/invoices/' + w.i.id)}>{w.i.number}</b> <span className="muted small">· {w.i.clientName} · total {inr(w.i.total)}</span>
              <div className="small">Shows received <b>{inr(w.i.paid)}</b> → really received <b>{inr(w.real)}</b> · balance becomes <b>{inr(num(w.i.total) - w.real)}</b></div></div>
            {canWrite && <button className="btn sm" onClick={() => act(() => fixInv(w), w.i.number + ' fixed')}>Fix</button>}
          </li>
        ))}</ul>
      </Card>
    )}
    {rev && <RevokePayment payment={rev} defaultReason="Entered by mistake / entered twice" onClose={() => setRev(null)} />}
  </>);
}
