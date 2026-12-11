import React, { useState } from 'react';
import { useCol, Card, useSettings } from '../ui';
import { Icon } from '../icons';
import { inr, sum, today, addDays } from '../utils';
import { quoteTotal } from '../workflow';
import { coTotal } from './OrderMoney';

/* The owner's end-of-day summary: what happened today across sales, money, service and the field — one tap to WhatsApp */
const ACTIVE_T = ['Open', 'In progress'];
const startOf = (ymd) => new Date(ymd + 'T00:00:00').getTime();
const lakh = (n) => (n >= 100000 ? '₹' + (n / 100000).toFixed(n >= 1e7 ? 0 : 2).replace(/\.?0+$/, '') + ' L' : inr(n));

export function useDailySummary(day) {
  const from = startOf(day), to = from + 86400000;
  const inDay = (ms) => ms >= from && ms < to;
  // only what changed since the start of that day is read
  const created = useCol('projects', [['createdAt', '>=', from]], true, { office: true });
  const quoted = useCol('projects', [['quote.date', '==', day]], true, { office: true });
  const confirmed = useCol('projects', [['orderConfirmedAt', '>=', from]], true, { office: true });
  const handed = useCol('projects', [['handoverAt', '>=', from]], true, { office: true });
  const payments = useCol('payments', [['date', '==', day]], true, { office: true });
  const newC = useCol('complaints', [['reportedAt', '>=', from]], true, { office: true });
  const solvedC = useCol('complaints', [['resolvedAt', '>=', from]], true, { office: true });
  const openC = useCol('complaints', [['status', 'in', ['Open', 'Assigned', 'In Progress']]], true, { office: true });
  const doneT = useCol('tasks', [['doneAt', '>=', from]], true, { office: true });
  const activeT = useCol('tasks', [['status', 'in', ACTIVE_T]], true, { office: true });
  const visits = useCol('visits', [['date', '==', day]], true, { office: true });
  const dispatches = useCol('dispatches', [['createdAt', '>=', from]], true, { office: true });
  const qr = useCol('liftReports', [['createdAt', '>=', from]], true, { office: true });
  const cos = useCol('changeOrders', [['decidedAt', '>=', from]], true, { office: true });
  const enquiries = created.filter((p) => inDay(p.createdAt || 0));
  const quotes = quoted;
  const orders = confirmed.filter((p) => inDay(p.orderConfirmedAt || 0));
  const handovers = handed.filter((p) => inDay(p.handoverAt || 0));
  const late = activeT.filter((x) => !x.cancelled && x.due && x.due < today());
  const approvedCo = cos.filter((c) => c.status === 'Approved' && inDay(c.decidedAt || 0));
  return {
    rows: [
      { k: 'enq', icon: 'enquiries', label: 'New enquiries', v: enquiries.length, sub: enquiries.slice(0, 3).map((p) => p.clientName).join(', ') },
      { k: 'quo', icon: 'orders', label: 'Quotations made', v: quotes.length, sub: quotes.length ? lakh(sum(quotes, quoteTotal)) : '' },
      { k: 'ord', icon: 'check', label: 'Orders confirmed', v: orders.length, sub: orders.length ? lakh(sum(orders, 'contractValue')) + ' · ' + orders.map((p) => p.clientName).join(', ') : '', good: orders.length > 0 },
      { k: 'pay', icon: 'billing', label: 'Payments received', v: lakh(sum(payments, 'amount')), sub: payments.length ? `${payments.length} payment${payments.length > 1 ? 's' : ''}` : 'None', good: payments.length > 0 },
      ...(approvedCo.length ? [{ k: 'co', icon: 'receipt', label: 'Extra work approved', v: lakh(sum(approvedCo, coTotal)), sub: approvedCo.map((c) => c.clientName).join(', ') }] : []),
      { k: 'cmp', icon: 'service', label: 'Complaints', v: `${newC.filter((c) => inDay(c.reportedAt)).length} new · ${solvedC.filter((c) => inDay(c.resolvedAt)).length} solved`, sub: `${openC.length} still open`, bad: openC.some((c) => c.priority?.startsWith('Critical')) },
      { k: 'tkt', icon: 'tasks', label: 'Tickets', v: `${doneT.filter((x) => inDay(x.doneAt)).length} done`, sub: late.length ? `${late.length} overdue` : 'None overdue', bad: late.length > 0 },
      { k: 'job', icon: 'tech', label: 'Field jobs', v: `${visits.filter((v) => v.status === 'Done').length} of ${visits.length} done`, sub: '' },
      { k: 'dis', icon: 'inventory', label: 'Material dispatched', v: dispatches.filter((d) => inDay(d.createdAt)).length, sub: dispatches.filter((d) => inDay(d.createdAt)).map((d) => d.clientName).slice(0, 3).join(', ') },
      ...(handovers.length ? [{ k: 'hand', icon: 'check', label: 'Lifts handed over', v: handovers.length, sub: handovers.map((p) => p.clientName).join(', '), good: true }] : []),
      ...(qr.filter((r) => inDay(r.createdAt)).length ? [{ k: 'qr', icon: 'qr', label: 'Problems reported by QR', v: qr.filter((r) => inDay(r.createdAt)).length, sub: '' }] : []),
    ],
  };
}

export function DailySummaryCard() {
  const company = useSettings();
  const [day, setDay] = useState(today());
  const { rows } = useDailySummary(day);
  const label = new Date(day + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const text = `*${company.name || 'Dee Cee Elevators'} — ${day === today() ? 'today' : label}* (${label})\n` + rows.map((r) => `• ${r.label}: ${r.v}${r.sub ? ' — ' + r.sub : ''}`).join('\n');
  return (
    <Card title="Day summary" className="day-sum" actions={<>
      <div className="chips">{[[today(), 'Today'], [addDays(today(), -1), 'Yesterday']].map(([d, n]) => <button key={d} className={'chip' + (day === d ? ' on' : '')} onClick={() => setDay(d)}>{n}</button>)}</div>
      <a className="btn ghost sm" href={'https://wa.me/?text=' + encodeURIComponent(text)} target="_blank" rel="noreferrer">Share on WhatsApp</a>
    </>}>
      <div className="ds-grid">{rows.map((r) => (
        <div key={r.k} className={'ds' + (r.bad ? ' bad' : r.good ? ' good' : '')}>
          <span className="ds-ico"><Icon k={r.icon} size={16} /></span>
          <div className="grow"><span className="muted small">{r.label}</span><b>{r.v}</b>{r.sub && <span className="small muted ds-sub">{r.sub}</span>}</div>
        </div>
      ))}</div>
    </Card>
  );
}
