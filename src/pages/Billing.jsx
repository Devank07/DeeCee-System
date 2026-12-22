import { ClientNo, Phone } from '../clientRef';
import MoneyOut from './MoneyOut';
import { waText } from '../prefs';
import CaExport from './CaExport';
import PaymentCheck, { usePaymentProblems } from './PaymentCheck';
import { AmcBillsDue, amcPeriods } from './Reminders';
import React, { useState } from 'react';
import { useCol, useDoc, PageHeader, Card, DataTable, Modal, act, go, Badge, Tabs, PrintDoc, useSettings, Stat, Note } from '../ui';
import { updateDoc, getOne, me } from '../data';
import { inr, fmtDate, today, num, sum, waLink, daysUntil, addDays, pct } from '../utils';
import { InvoiceForm, PaymentForm, DeletePayment, DeleteInvoice, RevokePayment } from './shared';
import { hasAny, isAdminU } from '../roles';

export const invStatus = (i) => {
  if (i.status === 'Cancelled') return 'Cancelled';
  const bal = num(i.total) - num(i.paid);
  if (bal <= 0.5) return 'Paid';
  if (i.dueDate && i.dueDate < today()) return 'Overdue';
  return num(i.paid) > 0 ? 'Partly Paid' : 'Unpaid';
};
const live = (i) => i.status !== 'Cancelled';

export default function Billing({ user, params }) {
  const tab = ['payments', 'receivables', 'orders', 'ca', 'check', 'cashflow', 'out'].includes(params[0]) ? params[0] : 'invoices';
  const invoices = useCol('invoices', [], true, { office: true });
  const payments = useCol('payments', [['date', '>=', addDays(today(), -400)]], true, { office: true, orderBy: ['date', 'desc'] });
  const payList = useCol('payments', [['date', '>=', addDays(today(), -400)]], true, { office: true, orderBy: ['date', 'desc'], withReversed: true });
  const [revPay, setRevPay] = useState(null);
  const [newInv, setNewInv] = useState(false);
  const openId = params[0] === 'invoices' && params[1];
  const canWrite = hasAny(user, 'accounts');
  const admin = isAdminU(user);
  const [delPay, setDelPay] = useState(null);
  const problems = usePaymentProblems(canWrite || admin).count;
  const due = invoices.filter((i) => live(i) && invStatus(i) !== 'Paid');
  const month = today().slice(0, 7);
  return (
    <div className="page">
      <PageHeader title="Billing & Payments" sub={canWrite || admin ? 'GST invoices, payments received and who owes what' : 'Invoices, payments received and who owes what — open an invoice to record a payment'} actions={canWrite && <button className="btn" onClick={() => setNewInv(true)}>+ New invoice</button>} />
      <div className="stats">
        <Stat label="Invoices outstanding" value={inr(sum(due, (i) => num(i.total) - num(i.paid)))} sub={`${due.length} invoices`} tone="amber" />
        <Stat label="Overdue" value={inr(sum(due.filter((i) => invStatus(i) === 'Overdue'), (i) => num(i.total) - num(i.paid)))} tone="red" />
        <Stat label="Invoiced this month" value={inr(sum(invoices.filter((i) => live(i) && (i.date || '').startsWith(month)), 'total'))} />
        <Stat label="Received this month" value={inr(sum(payments.filter((p) => (p.date || '').startsWith(month)), 'amount'))} tone="green" />
      </div>
      <Tabs value={tab} onChange={(k) => go('billing/' + k)} tabs={[{ key: 'invoices', label: 'Invoices' }, { key: 'payments', label: 'Payments received' }, { key: 'orders', label: 'Order balances' }, { key: 'receivables', label: 'Invoice ageing' }, { key: 'cashflow', label: 'Money coming in' }, ...(canWrite || admin ? [{ key: 'out', label: 'Money going out' }, { key: 'ca', label: 'Export for CA / Tally' }, { key: 'check', label: problems ? `Check payments (${problems})` : 'Check payments' }] : [])]} />
      {problems > 0 && tab !== 'check' && <Note tone="red"><b>{problems} payment problem{problems > 1 ? 's' : ''} found</b> — money entered twice, an order paid more than its value, or an invoice showing the wrong balance. <button className="link" onClick={() => go('billing/check')}>Check and fix ›</button></Note>}
      {tab === 'invoices' && (canWrite || admin) && <AmcBillsDue user={user} compact />}
      {tab === 'invoices' && (
        <Card pad={false}>
          <DataTable
            csvName="invoices" rows={invoices} onRow={(r) => go('billing/invoices/' + r.id)} initialSort={{ key: 'date', desc: true }}
            columns={[
              { mobile: 'sub', key: 'number', label: 'Invoice' },
              { key: 'date', label: 'Date', value: (r) => fmtDate(r.date), sortValue: (r) => r.date, csv: (r) => r.date },
              { mobile: 'title', key: 'clientName', label: 'Client', render: (r) => <>{r.clientName} <ClientNo projectId={r.projectId} clientId={r.clientId} /></>, csv: (r) => r.clientName },
              { mobile: 'hide', key: 'placeOfSupply', label: 'Place of supply' },
              { key: 'total', label: 'Amount', align: 'r', value: (r) => inr(r.total), sortValue: (r) => num(r.total), csv: (r) => r.total },
              { key: 'bal', label: 'Balance', align: 'r', value: (r) => (live(r) ? inr(num(r.total) - num(r.paid)) : '—'), sortValue: (r) => num(r.total) - num(r.paid), csv: (r) => (live(r) ? num(r.total) - num(r.paid) : 0) },
              { key: 'dueDate', label: 'Due', value: (r) => fmtDate(r.dueDate), sortValue: (r) => r.dueDate, csv: (r) => r.dueDate },
              { key: 'status', label: 'Status', render: (r) => <Badge>{invStatus(r)}</Badge>, csv: invStatus },
            ]}
          />
        </Card>
      )}
      {tab === 'payments' && (
        <Card pad={false}>
          <DataTable
            csvName="payments" rows={payList} initialSort={{ key: 'date', desc: true }} onRow={(r) => (r.projectId ? go('orders/' + r.projectId) : r.invoiceId && go('billing/invoices/' + r.invoiceId))}
            columns={[
              { mobile: 'sub', key: 'date', label: 'Date', value: (r) => fmtDate(r.date), sortValue: (r) => r.date, csv: (r) => r.date },
              { mobile: 'title', key: 'clientName', label: 'Client' },
              { key: 'projectCode', label: 'Order', value: (r) => r.projectCode || '—' },
              { key: 'invoiceNumber', label: 'Invoice', value: (r) => r.invoiceNumber || '—' },
              { key: 'mode', label: 'Mode' },
              { key: 'ref', label: 'Reference' },
              { mobile: 'sub', key: 'amount', label: 'Amount', align: 'r', render: (r) => (r.status === 'Reversed' ? <span title={r.reversedReason}><s className="muted">{inr(r.amount)}</s> <Badge tone="red">Reversed</Badge></span> : inr(r.amount)), sortValue: (r) => num(r.amount), csv: (r) => (r.status === 'Reversed' ? 0 : r.amount) },
              { key: 'status', label: 'Note', value: (r) => (r.status === 'Reversed' ? r.reversedReason || 'Reversed' : ''), csv: (r) => (r.status === 'Reversed' ? 'REVERSED: ' + (r.reversedReason || '') : '') },
              ...(canWrite || admin ? [{ key: 'del', label: '', noExport: true, render: (r) => <span className="nowrap">{canWrite && r.status !== 'Reversed' && <button className="btn ghost sm" onClick={(e) => { e.stopPropagation(); setRevPay(r); }}>Revoke</button>}{admin && <button className="btn ghost sm danger" onClick={(e) => { e.stopPropagation(); setDelPay(r); }}>Delete</button>}</span> }] : []),
            ]}
          />
          <p className="muted small pad-x">Showing the last 13 months.</p>
        </Card>
      )}
      {tab === 'orders' && <OrderBalances />}
      {tab === 'receivables' && <Receivables invoices={invoices.filter(live)} />}
      {tab === 'cashflow' && <CashFlow invoices={invoices.filter(live)} />}
      {tab === 'out' && (canWrite || admin) && <MoneyOut payments={payments} />}
      {tab === 'ca' && (canWrite || admin) && <CaExport />}
      {tab === 'check' && (canWrite || admin) && <PaymentCheck canWrite={canWrite} admin={admin} />}
      {newInv && <InvoiceForm onClose={() => setNewInv(false)} onSaved={(id) => go('billing/invoices/' + id)} />}
      {openId && <InvoiceView id={openId} canWrite={canWrite} canPay={hasAny(user, 'accounts', 'sales')} admin={admin} onClose={() => go('billing/invoices')} />}
      {delPay && <DeletePayment payment={delPay} onClose={() => setDelPay(null)} />}
      {revPay && <RevokePayment payment={revPay} onClose={() => setRevPay(null)} />}
    </div>
  );
}

function OrderBalances() {
  const projects = useCol('projects', [['status', 'in', ['Order', 'On Hold', 'Completed']]], true, { office: true });
  const pays = useCol('payments');
  const rows = projects.map((p) => {
    const got = sum(pays.filter((x) => x.projectId === p.id), 'amount');
    return { ...p, got, bal: num(p.contractValue) - got };
  }).filter((r) => r.bal > 0.5);
  return (
    <Card pad={false}>
      <DataTable csvName="order-balances" rows={rows} onRow={(r) => go('orders/' + r.id)} initialSort={{ key: 'bal', desc: true }}
        columns={[
          { mobile: 'title', key: 'clientName', label: 'Client', render: (r) => <><b>{r.clientName}</b><div className="muted small">{r.code} · {r.title}</div></>, csv: (r) => r.clientName },
          { key: 'adv', label: 'Advance', render: (r) => <Badge>{r.advance?.confirmed ? 'Received' : 'Pending'}</Badge>, csv: (r) => (r.advance?.confirmed ? 'Received' : 'Pending') },
          { key: 'contractValue', label: 'Order value', align: 'r', value: (r) => inr(r.contractValue), sortValue: (r) => num(r.contractValue), csv: (r) => r.contractValue },
          { key: 'got', label: 'Received', align: 'r', value: (r) => inr(r.got), sortValue: (r) => r.got, csv: (r) => r.got },
          { key: 'bal', label: 'Balance', align: 'r', render: (r) => <b>{inr(r.bal)}</b>, sortValue: (r) => r.bal, csv: (r) => r.bal },
        ]} />
    </Card>
  );
}

function Receivables({ invoices }) {
  const byClient = {};
  invoices.forEach((i) => {
    const bal = num(i.total) - num(i.paid);
    if (bal <= 0.5) return;
    const age = -daysUntil(i.date);
    const r = (byClient[i.clientId] ||= { id: i.clientId, clientName: i.clientName, b0: 0, b30: 0, b60: 0, b90: 0, total: 0 });
    r[age <= 30 ? 'b0' : age <= 60 ? 'b30' : age <= 90 ? 'b60' : 'b90'] += bal;
    r.total += bal;
  });
  return (
    <Card pad={false}>
      <DataTable
        csvName="receivables-ageing" rows={Object.values(byClient)} initialSort={{ key: 'total', desc: true }} onRow={(r) => go('clients/' + r.id)}
        columns={[
          { mobile: 'title', key: 'clientName', label: 'Client' },
          { key: 'b0', label: '0–30 days', align: 'r', value: (r) => inr(r.b0), sortValue: (r) => r.b0, csv: (r) => r.b0 },
          { key: 'b30', label: '31–60', align: 'r', value: (r) => inr(r.b30), sortValue: (r) => r.b30, csv: (r) => r.b30 },
          { key: 'b60', label: '61–90', align: 'r', value: (r) => inr(r.b60), sortValue: (r) => r.b60, csv: (r) => r.b60 },
          { key: 'b90', label: '90+', align: 'r', render: (r) => <span className={r.b90 ? 'danger-text' : ''}>{inr(r.b90)}</span>, sortValue: (r) => r.b90, csv: (r) => r.b90 },
          { key: 'total', label: 'Total due', align: 'r', render: (r) => <b>{inr(r.total)}</b>, sortValue: (r) => r.total, csv: (r) => r.total },
        ]}
      />
    </Card>
  );
}

function InvoiceView({ id, canWrite, canPay, admin, onClose }) {
  const inv = useDoc('invoices', id);
  const payments = useCol('payments', [['invoiceId', '==', id]], true, { withReversed: true });
  const livePays = payments.filter((p) => p.status !== 'Reversed');
  const [revPay, setRevPay] = useState(null);
  const company = useSettings();
  const [modal, setModal] = useState(null);
  const [delPay, setDelPay] = useState(null);
  if (!inv) return null;
  const bal = num(inv.total) - num(inv.paid);
  const cancelled = inv.status === 'Cancelled';
  const reminder = waText('payment', { client: inv.clientName, invoice: inv.number, amount: inr(bal), due: inv.dueDate ? fmtDate(inv.dueDate) : '', me: me()?.name || '', company: company.name }, `Dear ${inv.clientName}, a gentle reminder that ${inr(bal)} is pending against invoice ${inv.number} dated ${fmtDate(inv.date)}${inv.dueDate ? ' (due ' + fmtDate(inv.dueDate) + ')' : ''}. Kindly arrange the payment. Thank you — ${company.name}`);
  return (
    <>
      <Modal title={'Invoice ' + inv.number} onClose={onClose}
        footer={<>
          {canWrite && !livePays.length && !cancelled && <button className="btn ghost danger" onClick={() => setModal('cancel')}>Cancel invoice</button>}
          {admin && <button className="btn ghost danger" onClick={() => setModal('delete')}>Delete</button>}
          <span className="spacer" />
          {canWrite && !livePays.length && !cancelled && <button className="btn ghost" onClick={() => setModal('edit')}>Edit</button>}
          {bal > 0.5 && !cancelled && inv.phone && <a className="btn ghost" target="_blank" rel="noreferrer" href={waLink(inv.phone, reminder)}>WhatsApp reminder</a>}
          <button className="btn ghost" onClick={() => setModal('print')}>Print / PDF</button>
          {canPay && bal > 0.5 && !cancelled && <button className="btn" onClick={() => setModal('pay')}>Record payment</button>}
        </>}>
        {cancelled && <Note tone="red">This invoice was cancelled{inv.cancelReason ? ': ' + inv.cancelReason : ''}. It is kept for your records and excluded from all totals.</Note>}
        <dl className="dl">
          <dt>Client</dt><dd><a href={'#/clients/' + inv.clientId}>{inv.clientName}</a></dd>
          {inv.projectId && <><dt>Order</dt><dd><a href={'#/orders/' + inv.projectId}>Open client tab</a></dd></>}
          <dt>Date / due</dt><dd>{fmtDate(inv.date)} → {fmtDate(inv.dueDate)}</dd>
          <dt>Place of supply</dt><dd>{inv.placeOfSupply || '—'}</dd>
          <dt>Amount</dt><dd><b>{inr(inv.total)}</b> (incl. GST {pct(inv.gstRate)}%)</dd>
          <dt>Received</dt><dd>{inr(inv.paid)}</dd>
          <dt>Balance</dt><dd><b>{inr(bal)}</b> <Badge>{invStatus(inv)}</Badge></dd>
        </dl>
        <h4 className="section-title">Items</h4>
        <ul className="list">{(inv.items || []).map((it, i) => <li key={i}><span>{it.desc}{it.hsn && <span className="muted small"> · HSN/SAC {it.hsn}</span>}</span><span className="nowrap">{it.qty} × {inr(it.rate)}</span></li>)}</ul>
        {payments.length > 0 && (<>
          <h4 className="section-title">Payments</h4>
          <ul className="list">{payments.map((p) => <li key={p.id}><span>{fmtDate(p.date)} · {p.mode} {p.ref && '· ' + p.ref}{p.bank ? ' · ' + p.bank : ''}{p.status === 'Reversed' && <> · <Badge tone="red">Reversed</Badge> <span className="muted small">{p.reversedReason}</span></>}</span><span className="nowrap">{p.status === 'Reversed' ? <s className="muted">{inr(p.amount)}</s> : <b>{inr(p.amount)}</b>}{canWrite && p.status !== 'Reversed' && <button className="btn ghost sm" style={{ marginLeft: 8 }} onClick={() => setRevPay(p)}>Revoke</button>}{admin && <button className="btn ghost sm danger" style={{ marginLeft: 4 }} onClick={() => setDelPay(p)}>Delete</button>}</span></li>)}</ul>
        </>)}
      </Modal>
      {modal === 'pay' && <PaymentForm invoice={inv} onClose={() => setModal(null)} />}
      {modal === 'print' && <PrintDoc kind="Tax Invoice" doc={inv} company={company} onClose={() => setModal(null)} />}
      {modal === 'edit' && <InvoiceForm initial={inv} onClose={() => setModal(null)} />}
      {modal === 'cancel' && <CancelInvoice inv={inv} onClose={() => setModal(null)} />}
      {modal === 'delete' && <DeleteInvoice inv={inv} onClose={() => setModal(null)} onDeleted={onClose} />}
      {delPay && <DeletePayment payment={delPay} onClose={() => setDelPay(null)} />}
      {revPay && <RevokePayment payment={revPay} onClose={() => setRevPay(null)} />}
    </>
  );
}

function CancelInvoice({ inv, onClose }) {
  const [reason, setReason] = useState('');
  const save = async () => {
    await act(async () => {
      await updateDoc('invoices', inv.id, { status: 'Cancelled', cancelReason: reason, cancelledAt: Date.now() }, inv.number);
      if (inv.projectId && inv.milestone != null) {
        const p = await getOne('projects', inv.projectId);
        if (p?.milestones?.[inv.milestone]?.invoiceId === inv.id) await updateDoc('projects', p.id, { milestones: p.milestones.map((m, i) => (i === inv.milestone ? { ...m, invoiceId: null } : m)) }, p.code);
      }
    }, 'Invoice cancelled');
    onClose();
  };
  return (
    <Modal title={'Cancel ' + inv.number + '?'} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Keep invoice</button><button className="btn danger-btn" onClick={save}>Cancel invoice</button></>}>
      <p>The invoice number stays in your records marked CANCELLED and is excluded from dues. If it was raised for a milestone, you can raise a fresh invoice for it.</p>
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why this payment is being revoked" />
      <p className="muted small">If you filed this invoice in a GST return already, ask your CA whether a credit note is needed instead.</p>
    </Modal>
  );
}

/* Money coming in: what is due in the next 30 / 60 / 90 days — unpaid invoices by due date,
   order payment stages not billed yet (by the order's target date), and AMC bills coming up */
const BUCKETS = [['late', 'Overdue'], ['d30', 'Next 30 days'], ['d60', '31–60 days'], ['d90', '61–90 days'], ['nodate', 'Not billed, no date yet']];
function CashFlow({ invoices }) {
  const projects = useCol('projects', [['status', 'in', ['Order', 'On Hold', 'Completed']]], true, { office: true });
  const pays = useCol('payments');
  const amcs = useCol('amcs', [['status', '==', 'Active']], true, { office: true });
  const [show, setShow] = useState('');
  const t0 = today();
  const bucket = (d) => (!d ? 'nodate' : d < t0 ? 'late' : d <= addDays(t0, 30) ? 'd30' : d <= addDays(t0, 60) ? 'd60' : d <= addDays(t0, 90) ? 'd90' : null);
  const rows = [];
  invoices.forEach((i) => {
    const bal = num(i.total) - num(i.paid);
    if (bal < 1) return;
    rows.push({ k: 'i' + i.id, kind: 'Invoice', what: i.number, client: i.clientName, phone: i.phone, date: i.dueDate || i.date, amount: bal, go: 'billing/invoices/' + i.id });
  });
  projects.filter((p) => p.status !== 'Completed' || num(p.contractValue) > 0).forEach((p) => {
    (p.milestones || []).forEach((m, idx) => {
      if (m.invoiceId) return; // already in the invoice list
      const got = sum(pays.filter((x) => x.projectId === p.id && x.milestone === idx), 'amount');
      const left = num(m.amount) - got;
      if (left < 1) return;
      // the advance is due now; the last stages by the target date; anything else has no date yet
      const date = idx === 0 ? (p.advance?.confirmed ? null : t0) : p.expectedHandover && idx >= (p.milestones.length - 2) ? p.expectedHandover : null;
      rows.push({ k: 'm' + p.id + idx, kind: 'Order stage', what: `${m.name} — ${p.code || ''}`, client: p.clientName, phone: p.contactPhone, date, amount: left, go: 'orders/' + p.id });
    });
  });
  const billed = new Set(invoices.filter((i) => i.amcId).map((i) => i.amcId + '|' + (i.amcPeriod || '')));
  amcs.filter((a) => num(a.value) > 0).forEach((a) => {
    const ps = amcPeriods(a);
    ps.forEach((pd) => {
      if (pd.from > addDays(t0, 90) || pd.to < t0 || billed.has(a.id + '|' + pd.key)) return;
      rows.push({ k: 'a' + a.id + pd.key, kind: 'AMC bill', what: `${a.number} (${fmtDate(pd.from)} – ${fmtDate(pd.to)})`, client: a.clientName, date: pd.from < t0 ? t0 : pd.from, amount: Math.round(num(a.value) / ps.length), go: 'service/amc/' + a.id });
    });
  });
  rows.forEach((r) => { r.b = bucket(r.date); });
  const inB = (b) => rows.filter((r) => r.b === b);
  const list = rows.filter((r) => r.b && (!show || r.b === show)).sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
  return (<>
    <div className="stats">
      {BUCKETS.map(([b, label]) => <Stat key={b} label={label} value={inr(sum(inB(b), 'amount'))} sub={`${inB(b).length} item${inB(b).length === 1 ? '' : 's'}`} tone={b === 'late' && inB(b).length ? 'red' : b === 'd30' ? 'green' : ''} onClick={() => setShow(show === b ? '' : b)} />)}
    </div>
    <Card pad={false} title={show ? BUCKETS.find((x) => x[0] === show)[1] : 'Everything expected in the next 90 days'} actions={show && <button className="btn ghost sm" onClick={() => setShow('')}>Show all</button>}>
      <DataTable csvName="money-coming-in" rows={list} onRow={(r) => go(r.go)} empty={{ title: 'Nothing due', children: 'No unpaid invoices, unbilled order stages or AMC bills in the next 90 days.' }}
        columns={[
          { key: 'date', label: 'Expected', mobile: 'sub', value: (r) => (r.date ? fmtDate(r.date) : '—'), sortValue: (r) => r.date || '9', render: (r) => <span className={r.b === 'late' ? 'danger-text' : ''}>{r.date ? fmtDate(r.date) : '—'}{r.b === 'late' ? ` (${-daysUntil(r.date)}d late)` : ''}</span> },
          { key: 'client', label: 'Client', mobile: 'title' },
          { key: 'kind', label: 'From', render: (r) => <><Badge tone={r.kind === 'Invoice' ? 'blue' : r.kind === 'AMC bill' ? 'green' : 'grey'}>{r.kind}</Badge> <span className="small">{r.what}</span></>, csv: (r) => r.kind + ' ' + r.what },
          { key: 'amount', label: 'Amount', align: 'r', value: (r) => inr(r.amount), sortValue: (r) => r.amount, csv: (r) => r.amount },
        ]} />
    </Card>
    <p className="muted small">Order stages that are not invoiced yet: the advance counts as due now (until confirmed), the last two stages are expected by the order’s target handover date, and other stages show under “Not billed, no date yet”. AMC bills are the coming billing periods not invoiced yet.</p>
  </>);
}
