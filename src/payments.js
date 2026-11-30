// Payment checks shared by the payment form, Billing → Check payments and the client portal.
import { num, sum } from './utils';

export const livePay = (x) => x.status !== 'Reversed';

// What has really been received against an invoice: payments recorded on the invoice itself, plus payments
// recorded on the same order milestone before the invoice was raised (they were not linked to it yet).
export function invoiceReceived(inv, payments) {
  const own = payments.filter((p) => livePay(p) && p.invoiceId === inv.id);
  const ms = inv.projectId && inv.milestone != null && inv.milestone !== ''
    ? payments.filter((p) => livePay(p) && !p.invoiceId && p.projectId === inv.projectId && p.milestone === Number(inv.milestone))
    : [];
  return sum(own, 'amount') + sum(ms, 'amount');
}
export const unlinkedMilestonePays = (inv, payments) => (inv.projectId && inv.milestone != null && inv.milestone !== ''
  ? payments.filter((p) => livePay(p) && !p.invoiceId && p.projectId === inv.projectId && p.milestone === Number(inv.milestone))
  : []);

const days = (a, b) => Math.abs((new Date(a) - new Date(b)) / 86400000);
const sameRef = (a, b) => a.ref && b.ref && String(a.ref).replace(/\s/g, '').toLowerCase() === String(b.ref).replace(/\s/g, '').toLowerCase();
// Two entries that are probably the same money recorded twice
export const looksSame = (a, b) => a.id !== b.id && (a.projectId || a.clientId) === (b.projectId || b.clientId)
  && Math.abs(num(a.amount) - num(b.amount)) < 1 && (sameRef(a, b) || days(a.date, b.date) <= 10);

export function duplicatePairs(payments) {
  const list = payments.filter(livePay).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const out = [];
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => { if (looksSame(a, b)) out.push([a, b]); }));
  return out;
}
