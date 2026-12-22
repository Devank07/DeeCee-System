// The order pipeline: who does what, and when each step unlocks.
import { calcTotals, inr, num } from './utils';
import { stageDone, phaseDone, siteWorkDone, installPct, installComplete, matStatus, sent } from './installPlan';

export const STEPS = [
  { key: 'quote', label: 'Quotation', team: 'Sales' },
  { key: 'order', label: 'Order Confirmed', team: 'Sales' },
  { key: 'advance', label: 'Advance Received', team: 'Material / Accounts' },
  { key: 'drawing', label: 'Drawing Issued', team: 'Drawing' },
  { key: 'site', label: 'Site Ready', team: 'Installation' },
  { key: 'dispatch', label: 'Dispatch 1 — door frames, motor, rails', team: 'Material' },
  { key: 'install', label: 'Stages 1–4 — scaffolding to door frames', team: 'Installation' },
  { key: 'sitework', label: 'Client & civil work', team: 'Client / Installation' },
  { key: 'dispatch2', label: 'Dispatch 2 — cabin and the rest', team: 'Material' },
  { key: 'install2', label: 'Stages 5–6 — cabin & wiring', team: 'Installation' },
  { key: 'handover', label: 'Stage 7 — Handover', team: 'Installation' },
];

// Roles that act on each step (admin can act on all)
export const STEP_ROLES = {
  quote: ['sales'],
  order: ['sales'],
  advance: ['stores', 'accounts'],
  drawing: ['drawing'],
  site: ['projects', 'technician'],
  dispatch: ['stores'],
  install: ['projects', 'technician'],
  sitework: ['projects', 'technician'],
  dispatch2: ['stores'],
  install2: ['projects', 'technician'],
  handover: ['projects'],
};

// GST rate of the order: set in Order value & terms, else the quotation's
export const orderGstOf = (p) => (p?.orderBase > 0 && p?.orderGstAmt != null ? (Number(p.orderGstAmt) / Number(p.orderBase)) * 100 : Number(p?.orderGst ?? p?.quote?.gstRate ?? 18));
// order amount without GST: as entered on the order (exact), else worked back from the order value
export const orderValueEx = (p) => (p?.orderBase > 0 ? Math.round(Number(p.orderBase)) : Math.round((Number(p?.contractValue) || 0) / (1 + orderGstOf(p) / 100)));
// the three order money fields kept together: amount without GST + GST (₹) = order value
export const orderMoneyFields = (base, gstAmt) => {
  const b = Math.round(Number(base) || 0), g = Math.round(Number(gstAmt) || 0);
  return { orderBase: b, orderGstAmt: g, orderGst: b ? +((g / b) * 100).toFixed(4) : 0, contractValue: b + g };
};
export const quoteTotal = (p) => calcTotals(p.quote?.items || [], p.quote?.gstRate ?? 18, p.quote?.discount || 0).total;

export function steps(p) {
  const confirmed = !!p.orderConfirmedAt;
  const adv = !!p.advance?.confirmed;
  const drawingDone = ['Issued', 'Approved'].includes(p.drawing?.status);
  const siteReady = p.site?.status === 'Ready';
  const dispatched = sent(p, 1);
  const dispatched2 = sent(p, 2);
  const ph1 = phaseDone(p, 1);
  const sw = siteWorkDone(p);
  const installed = installComplete(p) || p.install?.status === 'Completed';
  const pct = installPct(p);
  const matDetail = (phase) => { const st = matStatus(p, phase); const m = (phase === 2 ? p.material2 : p.material) || {}; return st === 'Delivered' ? 'Delivered' : !['Dispatched', 'Delivered', 'Pending'].includes(st) ? st + (m.neededBy ? ' · by ' + m.neededBy.split('-').reverse().slice(0, 2).join('/') : '') : ''; };
  const handed = !!p.handoverAt;
  const qt = quoteTotal(p);
  const halted = ['Lost', 'Cancelled', 'On Hold'].includes(p.status);
  const s = {
    quote: { done: qt > 0 || confirmed, waiting: null, detail: confirmed ? '' : qt > 0 ? inr(qt) : 'Price to be entered' },
    order: { done: confirmed, waiting: qt > 0 || confirmed ? null : 'Waiting for quotation price', at: p.orderConfirmedAt },
    advance: { done: adv, waiting: confirmed ? null : 'Waiting for order', at: p.advance?.at, detail: adv && p.advance?.amount ? inr(p.advance.amount) : '' },
    drawing: {
      done: drawingDone, waiting: !confirmed ? 'Waiting for order' : !adv ? 'Waiting for advance' : null, at: p.drawing?.at,
      detail: p.drawing?.status === 'Approved' ? `Rev ${p.drawing.rev} · approved` : drawingDone ? `Rev ${p.drawing.rev}` : '',
    },
    site: { done: siteReady, waiting: confirmed ? null : 'Waiting for order', at: p.site?.at, detail: p.site?.status === 'Not ready' ? 'Not ready yet' : '' },
    dispatch: { done: dispatched, waiting: !adv ? 'Waiting for advance' : !siteReady ? 'Waiting for site ready' : null, at: p.material?.at, detail: matDetail(1) },
    install: { done: ph1 || installed, waiting: dispatched ? null : 'Waiting for dispatch 1', at: p.install?.at, detail: !ph1 && pct ? `${['s1', 's2', 's3', 's4'].filter((k) => stageDone(p, k)).length} of 4 stages done` : '' },
    sitework: { done: sw.all || installed, waiting: dispatched ? null : 'Waiting for dispatch 1', detail: sw.all ? '' : `${sw.count} of ${sw.total} done` },
    dispatch2: { done: dispatched2, waiting: !dispatched ? 'Waiting for dispatch 1' : !p.material2?.requested && !sw.all && !['Procuring', 'Ready to dispatch'].includes(p.material2?.status) ? 'Waiting for client & civil work' : null, at: p.material2?.at, detail: matDetail(2) || (!dispatched2 && !sw.all && dispatched ? 'client & civil work pending' : '') },
    install2: { done: installed, waiting: dispatched2 ? null : 'Waiting for dispatch 2', at: p.install?.at, detail: !installed && pct ? `${pct}% done` : '' },
    handover: { done: handed, waiting: installed ? null : 'Waiting for stages 5–6', at: p.handoverAt },
  };
  if (!confirmed) s.quote.done = false; // during enquiry the quote step stays open until the order is confirmed
  return STEPS.map((st) => {
    const x = s[st.key];
    return { ...st, ...x, open: !halted && !x.done && !x.waiting };
  });
}

export const currentStep = (p) => {
  const i = steps(p).findIndex((s) => !s.done);
  return i === -1 ? STEPS.length : i;
};
export const progressPct = (p) => Math.round((steps(p).filter((s) => s.done).length / STEPS.length) * 100);

export function openTasks(p, roles) {
  const r = Array.isArray(roles) ? roles : [roles];
  return steps(p).filter((s) => s.open && (r.includes('admin') || STEP_ROLES[s.key].some((k) => r.includes(k))));
}
export const nextText = (p) => {
  const open = steps(p).filter((s) => s.open);
  return open.length ? open.map((s) => `${s.team}: ${s.label}`).join(' · ') : p.status === 'Completed' ? 'Handed over' : '—';
};

export { installPct };

export function milestoneStatus(m, paid) {
  if (num(paid) >= num(m.amount) - 0.5 && num(m.amount) > 0) return 'Paid';
  if (num(paid) > 0) return 'Part paid';
  if (m.invoiceId) return 'Invoiced';
  return 'Due later';
}
