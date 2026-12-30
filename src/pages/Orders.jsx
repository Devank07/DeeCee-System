import { TaskForm, autoTicket } from './Team';
import { startFreeService, StartFreeService } from './Service';
import { freeMonthsOf } from '../proposal';
import { AskRating } from './Ratings';
import { FollowHistory } from './FollowUps';
import { SiteProblemsCard, OnSiteToday, PhoneHandoverNote, PlanChecklist } from './SiteWork';
import { installPct, sent, installComplete, matStatus } from '../installPlan';
import { waText, pref } from '../prefs';
import { useOfficeView, inOfficeView } from '../office';
import { OrderLifts } from './Lifts';
import { ChangeOrders, OrderCosts } from './OrderMoney';
import { DiaryCard } from './Calendar';
import { SurveyCard } from './Survey';
import { MaterialCard } from './material';
import { ClientNo, Phone, useClientNos } from '../clientRef';
import { LicenceCard } from './Reminders';
import { CancelOrder, RestoreOrder, canCancelOrder } from './CancelOrder';
import React, { useEffect, useState } from 'react';
import { goReplace, useCol, useDoc, MoreMenu, PageHeader, Card, DataTable, Modal, Field, Select, useForm, act, go, Badge, Pipeline, MiniPipeline, ProgressBar, ActivityFeed, PhotoUploader, PhotoGrid, FileList, FileUpload, Empty, Stat, Note, PrintDoc, useSettings, OfficeTabs, officeColumn, OrderAmount } from '../ui';
import { updateDoc, deleteDoc, postActivity, restampTeam, me, setDoc } from '../data';
import { SITE_CHECKLIST, STATE_NAMES, LEAD_SOURCES } from '../constants';
import { inr, fmtDate, fmtDateTime, today, num, sum, waLink, mapsLink, daysUntil, shortRef, refSortKey, addrLine, pct, quoteClientNo, addMonths, addDays } from '../utils';
import { steps, openTasks, nextText, progressPct, quoteTotal, milestoneStatus, orderGstOf, orderValueEx, orderMoneyFields } from '../workflow';
import { VisitForm, InvoiceForm, PaymentForm, DeletePayment, RevokePayment, teamOptions, can } from './shared';
import { ProjectRequests } from './ClientRequests';
import PortalInvite from './PortalInvite';
import HandoverPack from './HandoverPack';
import { ContactSync } from '../contacts';
import { ConfirmOrder, EnquiryStatus } from './Enquiries';
import ProposalForm, { orderDiff, DiffList } from './ProposalForm';
import ProposalDoc from './ProposalDoc';
import { nextRevRef } from '../proposal';
import { calcTotals } from '../utils';
const shortRev = (ref) => String(ref || '').split('/').pop();
const quoteTotalOf = (q) => calcTotals(q?.items || [], q?.gstRate ?? 18, q?.discount || 0).total;
import { SiteForm, InstallForm } from './siteForms';
import { DispatchForm } from './Inventory';
import { hasAny, rolesOf, isAdminU, isOfficeU } from '../roles';

export default function Orders({ user, params }) {
  if (params[0]) return <ClientTab id={params[0]} user={user} />;
  return <OrderList user={user} />;
}

/* ---- Order date filter: month, year, financial year or a date range ---- */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const orderAt = (p) => p.orderConfirmedAt || p.createdAt || 0;
const ymOf = (ts) => { const d = new Date(ts); return d.getFullYear() * 100 + d.getMonth(); };
const fyOfTs = (ts) => { const d = new Date(ts); return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; };
const fyLabel = (y) => `FY ${y}-${String(y + 1).slice(2)}`;
const PERIOD_KEY = 'dc_orders_period';
function periodTest(v, from, to) {
  if (!v) return () => true;
  const [k, x] = v.split(':');
  if (k === 'm') return (p) => orderAt(p) && ymOf(orderAt(p)) === +x;
  if (k === 'y') return (p) => orderAt(p) && new Date(orderAt(p)).getFullYear() === +x;
  if (k === 'fy') return (p) => orderAt(p) && fyOfTs(orderAt(p)) === +x;
  if (k === 'range') {
    const a = from ? new Date(from + 'T00:00:00').getTime() : -Infinity;
    const b = to ? new Date(to + 'T23:59:59').getTime() : Infinity;
    return (p) => orderAt(p) >= a && orderAt(p) <= b;
  }
  return () => true;
}
function PeriodFilter({ rows, value, onChange, from, to, onRange }) {
  // only months / years that actually have orders, newest first
  const months = [...new Set(rows.map(orderAt).filter(Boolean).map(ymOf))].sort((a, b) => b - a);
  const years = [...new Set(months.map((m) => Math.floor(m / 100)))];
  const fys = [...new Set(rows.map(orderAt).filter(Boolean).map(fyOfTs))].sort((a, b) => b - a);
  const now = new Date(); const thisM = ymOf(now.getTime()); const lastM = ymOf(new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime());
  const mLabel = (m) => MON[m % 100] + ' ' + Math.floor(m / 100);
  return (
    <div className="row gap wrap ord-period">
      <label className="muted small" htmlFor="ord-period">Order date</label>
      <select id="ord-period" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All time</option>
        <option value={'m:' + thisM}>This month ({mLabel(thisM)})</option>
        <option value={'m:' + lastM}>Last month ({mLabel(lastM)})</option>
        <option value="range">Pick dates…</option>
        {fys.length > 0 && <optgroup label="Financial year">{fys.map((y) => <option key={y} value={'fy:' + y}>{fyLabel(y)}</option>)}</optgroup>}
        {years.length > 0 && <optgroup label="Year">{years.map((y) => <option key={y} value={'y:' + y}>{y}</option>)}</optgroup>}
        {months.length > 0 && <optgroup label="Month">{months.map((m) => <option key={m} value={'m:' + m}>{mLabel(m)}</option>)}</optgroup>}
      </select>
      {value === 'range' && <>
        <input type="date" aria-label="From" value={from} onChange={(e) => onRange(e.target.value, to)} />
        <span className="muted small">to</span>
        <input type="date" aria-label="To" value={to} onChange={(e) => onRange(from, e.target.value)} />
      </>}
      {value && <button className="btn ghost sm" onClick={() => onChange('')}>Clear</button>}
    </div>
  );
}

function OrderList({ user }) {
  const everything = useCol('projects', [['status', 'in', ['Order', 'On Hold', 'Completed', 'Cancelled']]]);
  const ov = useOfficeView();
  const projects0 = ov.multi && ov.view !== 'all' ? everything.filter(inOfficeView) : everything;
  const cnos = useClientNos(isOfficeU(user));
  const payments = useCol('payments', [], hasAny(user, 'accounts', 'stores', 'sales'));
  // order date filter — remembered on this device
  const saved = (() => { try { return JSON.parse(localStorage.getItem(PERIOD_KEY)) || {}; } catch { return {}; } })();
  const [period, setPeriod0] = useState(saved.v || '');
  const [range, setRange0] = useState({ from: saved.from || '', to: saved.to || '' });
  const keep = (v, r) => { try { localStorage.setItem(PERIOD_KEY, JSON.stringify({ v, ...r })); } catch { /* ignore */ } };
  const setPeriod = (v) => { setPeriod0(v); keep(v, range); };
  const setRange = (from, to) => { setRange0({ from, to }); keep(period, { from, to }); };
  const inPeriod = periodTest(period, range.from, range.to);
  const projects = projects0.filter(inPeriod);
  const mine = projects.filter((p) => p.status === 'Order' && openTasks(p, rolesOf(user)).length);
  const [tab, setTab] = useState(() => pref('ordersTab') || (isAdminU(user) ? 'Active' : 'mine'));
  const groups = {
    mine: mine,
    Active: projects.filter((p) => p.status === 'Order'),
    'On Hold': projects.filter((p) => p.status === 'On Hold'),
    Completed: projects.filter((p) => p.status === 'Completed'),
    Cancelled: projects.filter((p) => p.status === 'Cancelled'),
    All: projects.filter((p) => p.status !== 'Cancelled'),
  };
  const received = (pid) => sum(payments.filter((x) => x.projectId === pid), 'amount');
  const showMoney = payments.length > 0 || hasAny(user, 'accounts', 'stores', 'sales');
  return (
    <div className="page">
      <ContactSync projects={projects} />
      <PageHeader title="Orders" sub="Every confirmed order from advance to handover. Each team sees what is waiting for them." />
      <OfficeTabs rows={everything.filter((p) => ['Order', 'On Hold'].includes(p.status))} />
      <PeriodFilter rows={projects0} value={period} onChange={setPeriod} from={range.from} to={range.to} onRange={setRange} />
      {period && <p className="muted small ord-sum">{groups[tab].length} order{groups[tab].length === 1 ? '' : 's'} confirmed in this period{showMoney ? ' · order value ' + inr(sum(groups[tab], 'contractValue')) + ' · received ' + inr(groups[tab].reduce((a, p) => a + received(p.id), 0)) : ''}</p>}
      <div className="chips">
        {Object.entries(groups).map(([k, v]) => (
          <button key={k} className={'chip' + (tab === k ? ' on' : '') + (k === 'mine' && v.length ? ' attn' : '')} onClick={() => setTab(k)}>
            {k === 'mine' ? (isAdminU(user) ? 'Needs action' : 'Waiting for my team') : k} <span>{v.length}</span>
          </button>
        ))}
      </div>
      <Card pad={false}>
        <DataTable
          csvName="orders" rows={groups[tab]} onRow={(r) => go('orders/' + r.id)} initialSort={{ key: 'code', desc: true }}
          empty={tab === 'mine' ? 'Nothing is waiting for your team right now' : undefined}
          columns={[
            ...officeColumn(ov.multi),
            // the short quotation number (…/2866A → 2866A) is how the office refers to a client
            { key: 'clientNo', label: 'Client no.', render: (r) => <span className="qno">{shortRef(r.quote?.refNo || r.quoteNo) || '—'}</span>, sortValue: (r) => refSortKey(r.quote?.refNo || r.quoteNo), csv: (r) => shortRef(r.quote?.refNo || r.quoteNo) },
            { mobile: 'title', key: 'code', label: 'Order', render: (r) => <><b>{r.clientName}</b><div className="muted small">{[addrLine(r.siteAddress, r.siteCity), r.contactPhone].filter(Boolean).join(' · ')}</div><div className="muted small">{r.title}</div></>, csv: (r) => `${r.code} ${r.clientName} / ${r.title}` },
            { mobile: 'hide', key: 'orderAt', label: 'Order date', sortValue: orderAt, render: (r) => orderAt(r) ? <><span>{fmtDate(orderAt(r))}</span><div className="muted small">{MON[new Date(orderAt(r)).getMonth()]} {new Date(orderAt(r)).getFullYear()}</div></> : <span className="muted">—</span>, csv: (r) => (orderAt(r) ? fmtDate(orderAt(r)) : '') },
            { mobile: 'hide', key: 'progress', label: 'Progress', render: (r) => <div className="stage-cell"><MiniPipeline p={r} /><span className="muted small">{progressPct(r)}%</span></div>, sortValue: progressPct, csv: progressPct },
            { key: 'next', label: 'Next step', render: (r) => <span className="small">{nextText(r)}</span>, csv: nextText },
            { key: 'teamName', label: 'Site team', value: (r) => r.teamName || '—' },
            ...(showMoney ? [{ key: 'pay', label: 'Received / Value', align: 'r', render: (r) => <><b>{inr(received(r.id))}</b><div className="muted small">of {inr(r.contractValue)}</div></>, sortValue: (r) => received(r.id), csv: (r) => received(r.id) + ' / ' + r.contractValue }] : []),
            { key: 'expectedHandover', label: 'Target', render: (r) => <span className={r.status === 'Order' && daysUntil(r.expectedHandover) < 0 ? 'danger-text' : ''}>{fmtDate(r.expectedHandover)}</span>, csv: (r) => r.expectedHandover },
          ]}
        />
      </Card>
    </div>
  );
}

/* ================= CLIENT TAB ================= */
export function ClientTab({ id, user }) {
  const p = useDoc('projects', id);
  // an enquiry opens under "Enquiries", an order under "Orders" — whichever link was used
  useEffect(() => {
    if (!p) return;
    const want = ['Enquiry', 'Lost'].includes(p.status) ? 'enquiries' : 'orders';
    if (!location.hash.startsWith('#/' + want + '/')) goReplace(want + '/' + id);
  }, [p?.status, id]);
  const company = useSettings();
  const office = isOfficeU(user);
  const moneyRoles = can(user, 'stores', 'accounts', 'sales');
  const payments = useCol('payments', [['projectId', '==', id]], moneyRoles);
  const payList = useCol('payments', [['projectId', '==', id]], moneyRoles, { withReversed: true });
  const invoices = useCol('invoices', [['projectId', '==', id]], moneyRoles);
  const activity = useCol('activity', [['projectId', '==', id]]);
  const visits = useCol('visits', [['projectId', '==', id]]);
  const dispatches = useCol('dispatches', [['projectId', '==', id]]);
  const pos = useCol('purchaseOrders', [['projectId', '==', id]]);
  const drawings = useCol('files', [['projectId', '==', id], ['kind', '==', 'Drawing']]);
  const teams = useCol('teams');
  const [modal, setModal] = useState(null);
  const [note, setNote] = useState('');
  const [shareClient, setShareClient] = useState(false);
  const [shareTeam, setShareTeam] = useState(true);
  // big orders are split into tabs; the last tab used is remembered, the first time it follows the person's team
  const [tab, setTabS] = useState(() => { try { const v = sessionStorage.getItem('dc_order_tab'); if (v) return v; } catch { /* ignore */ } return can(user, 'accounts') && !can(user, 'projects') ? 'money' : can(user, 'projects', 'stores', 'drawing') && !can(user, 'sales') ? 'site' : 'overview'; });
  const setTab = (v) => { setTabS(v); try { sessionStorage.setItem('dc_order_tab', v); } catch { /* ignore */ } };
  if (p === undefined) return <div className="page"><Empty>Loading…</Empty></div>;
  if (p === null || !office) return <div className="page"><Empty>This client tab doesn't exist or you don't have access.</Empty></div>;

  const st = Object.fromEntries(steps(p).map((s) => [s.key, s]));
  const enquiry = p.status === 'Enquiry' || p.status === 'Lost';
  const tabNow = tab === 'money' && !moneyRoles ? 'overview' : tab;
  const adv = !!p.advance?.confirmed;
  const siteReady = p.site?.status === 'Ready';
  const dispatched = sent(p, 1);
  const received = sum(payments, 'amount');
  const paidFor = (i) => sum(payments.filter((x) => x.milestone === i), 'amount');
  const qTotal = quoteTotal(p);
  const nextRev = drawings.length ? Math.max(...drawings.map((d) => num(d.rev))) + 1 : 0;
  const isAdmin = isAdminU(user);
  const myTasks = openTasks(p, rolesOf(user));
  const close = () => setModal(null);

  const setTeam = (teamId) => act(async () => {
    const t = teams.find((x) => x.id === teamId);
    await updateDoc('projects', p.id, { teamId: teamId || null, teamName: t?.name || '' }, p.code);
    await restampTeam(p.id, teamId);
    if (t) await postActivity({ projectId: p.id, clientId: p.clientId, text: `${t.name} assigned to this site.`, visibleToClient: false, teamId, kind: 'team' });
  }, 'Site team updated');
  const approveDrawing = () => act(async () => {
    await updateDoc('projects', p.id, { drawing: { ...p.drawing, status: 'Approved', approvedAt: Date.now() } }, p.code);
    await postActivity({ projectId: p.id, clientId: p.clientId, text: `Drawing Rev ${p.drawing?.rev ?? 0} approved by client.`, visibleToClient: true, teamId: p.teamId || null, kind: 'drawing' });
  }, 'Drawing marked approved');
  const postNote = async () => {
    if (!note.trim()) return;
    await act(() => postActivity({ projectId: p.id, clientId: p.clientId, text: note.trim(), visibleToClient: shareClient, teamId: shareTeam ? p.teamId || null : null }), 'Update posted');
    setNote(''); setShareClient(false);
  };
  const lock = (ok, reason) => (ok || isAdmin ? null : reason);

  return (
    <div className="page">
      <PageHeader
        title={p.clientName}
        sub={<><ClientNo projectId={p.id} clientId={p.clientId} /> {p.title} · {p.code || p.quoteNo} · <Badge>{p.status}</Badge>{p.teamName && <> · {p.teamName}</>}{p.contactPhone && <> · <Phone phone={p.contactPhone} msg={`Dear ${p.contactPerson || p.clientName}, `} /></>}</>}
        actions={<>
          <button className="btn ghost" onClick={() => go(enquiry ? 'enquiries' : 'orders')}>← Back</button>
          {p.contactPhone && <a className="btn ghost" target="_blank" rel="noreferrer" href={waLink(p.contactPhone, `Dear ${p.contactPerson || p.clientName}, update on your lift ${p.code || ''}: ${nextText(p)}. — ${company.name}`)}>WhatsApp</a>}
          <button className="btn ghost" onClick={() => setModal({ t: 'task' })}>+ Ticket</button>
          <MoreMenu items={[
            p.clientId && can(user, 'sales', 'accounts') && { label: 'Client portal', onClick: () => setModal({ t: 'invite' }) },
            can(user, 'sales', 'projects') && { label: 'Edit details', onClick: () => setModal({ t: 'edit' }) },
            p.orderConfirmedAt && can(user, 'sales', 'accounts') && { label: 'Order value & terms', onClick: () => setModal({ t: 'terms' }) },
            ['Order', 'On Hold'].includes(p.status) && canCancelOrder(user) && '-',
            ['Order', 'On Hold'].includes(p.status) && canCancelOrder(user) && { label: 'Cancel order', danger: true, onClick: () => setModal({ t: 'cancelOrder' }) },
          ]} />
        </>}
      />

      {p.status === 'Cancelled' && <Note tone="red"><b>This order is cancelled</b>{p.cancel?.at ? ` — ${fmtDate(p.cancel.at)}${p.cancel.by ? ' by ' + p.cancel.by : ''}` : ''}{p.cancel?.reason ? `. Reason: ${p.cancel.reason}` : ''}.{received > 0 ? ` ${inr(received)} was received — refund or adjust with Accounts.` : ''}
        {canCancelOrder(user) && <div style={{ marginTop: 8 }}><button className="btn sm" onClick={() => setModal({ t: 'restoreOrder' })}>Put the order back</button></div>}</Note>}
      <Card><Pipeline p={p} /></Card>
      {p.orderConfirmedAt && <OnSiteToday projectId={p.id} />}
      <PhoneHandoverNote p={p} canConfirm={can(user, 'projects')} onConfirm={() => setModal({ t: 'handover' })} />
      {p.orderConfirmedAt && <SiteProblemsCard projectId={p.id} canAct={can(user, 'projects', 'stores', 'service', 'sales')} />}
      {p.orderChanges?.length > 0 && <OrderChanges p={p} />}
      <ContactSync projects={[p]} />
      <ProjectRequests p={p} user={user}
        onConfirmOrder={(r) => setModal({ t: 'confirm', req: r })}
        onRecordPayment={(r) => setModal({ t: 'pay', milestone: r.milestone ?? undefined, confirmAdvance: r.milestone === 0 && !adv ? true : undefined, prefill: { amount: r.amount, date: r.date, mode: r.mode, ref: r.ref, bank: r.bank || '' }, req: r })}
        onApproveDrawing={(r) => act(async () => {
          await updateDoc('projects', p.id, { drawing: { ...p.drawing, status: 'Approved', approvedAt: Date.now() } }, p.code);
          await postActivity({ projectId: p.id, clientId: p.clientId, text: `Drawing Rev ${r.rev ?? p.drawing?.rev ?? 0} approved by client. Thank you!`, visibleToClient: true, teamId: p.teamId || null, kind: 'drawing' });
          await updateDoc('clientRequests', r.id, { status: 'Done', doneAt: Date.now(), doneBy: me()?.name || '' });
        }, 'Drawing marked approved')}
        onSiteReady={(r) => act(async () => {
          await updateDoc('projects', p.id, { site: { ...(p.site || {}), status: 'Ready', at: Date.now(), by: me()?.name || '', notes: 'Reported ready by client and verified' } }, p.code);
          await postActivity({ projectId: p.id, clientId: p.clientId, text: 'Site confirmed ready for installation. Thank you!', visibleToClient: true, teamId: p.teamId || null, kind: 'site' });
          await updateDoc('clientRequests', r.id, { status: 'Done', doneAt: Date.now(), doneBy: me()?.name || '' });
        }, 'Site marked ready')} />
      {myTasks.length > 0 && p.status !== 'Lost' && (
        <Note tone="blue"><b>Waiting for {isAdmin ? 'action' : 'your team'}:</b> {myTasks.map((s) => s.label).join(', ')}</Note>
      )}

      {enquiry && (
        <div className="grid-2">
          <QuoteCard p={p} user={user} company={company} setModal={setModal} qTotal={qTotal} />
          <Card title="Enquiry" actions={can(user, 'sales') && p.status === 'Enquiry' && <button className="btn ghost sm" onClick={() => setModal({ t: 'enq' })}>Update follow-up</button>}>
            <dl className="dl">
              <dt>Stage</dt><dd><Badge>{p.status === 'Lost' ? 'Lost' : p.enquiry?.status}</Badge></dd>
              <dt>Source</dt><dd>{p.enquiry?.source || '—'}</dd>
              {p.enquiry?.referredBy && <><dt>{p.enquiry.source === 'Architect / Builder' ? 'Architect / builder' : 'Referred by'}</dt><dd>{p.enquiry.referredBy}{p.enquiry.referredPhone && <> · <Phone phone={p.enquiry.referredPhone} msg={`Hello ${p.enquiry.referredBy}, `} /></>}</dd></>}
              <dt>Follow-up</dt><dd className={p.enquiry?.followUpDate <= today() ? 'danger-text' : ''}>{fmtDate(p.enquiry?.followUpDate)}<FollowHistory p={p} /></dd>
              <dt>Sales</dt><dd>{p.salesName || '—'}</dd>
              {p.enquiry?.notes && <><dt>Notes</dt><dd className="pre">{p.enquiry.notes}</dd></>}
              {p.enquiry?.lostReason && <><dt>Lost reason</dt><dd>{p.enquiry.lostReason}</dd></>}
            </dl>
            {p.status === 'Lost' && can(user, 'sales') && <button className="btn ghost sm" onClick={() => act(() => updateDoc('projects', p.id, { status: 'Enquiry' }, p.quoteNo), 'Re-opened')}>Re-open enquiry</button>}
          </Card>
        </div>
      )}

      {!enquiry && (
        <div className="seg-tabs order-tabs" role="tablist" aria-label="Order sections">
          {[['overview', 'Overview'], ...(moneyRoles ? [['money', 'Money']] : []), ['site', 'Site & material', 'Site'], ['docs', 'Photos & documents', 'Files']].map(([k, l, sh]) => (
            <button key={k} role="tab" aria-selected={tabNow === k} className={tabNow === k ? 'on' : ''} onClick={() => setTab(k)}>{sh ? <><span className="tab-long">{l}</span><span className="tab-short" aria-hidden="true">{sh}</span></> : l}</button>
          ))}
        </div>
      )}
      {!enquiry && tabNow === 'overview' && (
        <div className="grid-2">
          <OrderGlance p={p} received={received} adv={adv} canMoney={moneyRoles} dispatched={dispatched} onTab={setTab} />
          <QuoteCard p={p} user={user} company={company} setModal={setModal} qTotal={qTotal} compact />
        </div>
      )}
      {!enquiry && tabNow === 'money' && (
        <div className="grid-2">
          {/* PAYMENTS & ADVANCE */}
          {moneyRoles && (
            <Card title="Payments" actions={can(user, 'stores', 'accounts', 'sales') && <button className="btn ghost sm" onClick={() => setModal({ t: 'pay' })}>Record payment</button>}>
              {!adv && (
                <div className="gate">
                  <b>Advance not received yet.</b> Drawing and material dispatch unlock once the advance is confirmed.
                  {can(user, 'stores', 'accounts', 'sales') && <div><button className="btn sm" onClick={() => setModal({ t: 'pay', milestone: 0, confirmAdvance: true })}>Confirm advance received</button></div>}
                </div>
              )}
              <div className="pay-sum">
                <div><span>Order value</span><b>{inr(p.contractValue)}</b></div>
                <div><span>Received</span><b className="ok-text">{inr(received)}</b></div>
                <div><span>Balance</span><b>{inr(num(p.contractValue) - received)}</b></div>
              </div>
              <table className="mini-table"><tbody>
                {(p.milestones || []).map((m, i) => {
                  const inv = invoices.find((x) => x.id === m.invoiceId);
                  return (
                    <tr key={i}>
                      <td><b>{m.name}</b><div className="muted small">{m.percent}% · {inr(m.amount)}{paidFor(i) > 0 && ` · received ${inr(paidFor(i))}`}</div></td>
                      <td><Badge>{milestoneStatus(m, paidFor(i))}</Badge>{inv && <div className="small"><a href={'#/billing/invoices/' + inv.id}>{inv.number}</a></div>}</td>
                      <td className="r">{!m.invoiceId && can(user, 'accounts') && <button className="btn ghost sm" onClick={() => setModal({ t: 'invoice', i, m })}>Raise invoice</button>}</td>
                    </tr>
                  );
                })}
              </tbody></table>
              {payList.length > 0 && (
                <details className="small" style={{ marginTop: 8 }}>
                  <summary className="muted">Payments received ({payments.length}){payList.length > payments.length ? ` · ${payList.length - payments.length} reversed` : ''}{can(user, 'accounts') ? ' — revoke or delete an entry' : ''}</summary>
                  <ul className="list">{[...payList].sort((a, b) => (a.date < b.date ? 1 : -1)).map((x) => (
                    <li key={x.id}><span>{fmtDate(x.date)} · {x.mode}{x.ref ? ' · ' + x.ref : ''}{x.bank ? ' · ' + x.bank : ''}{x.invoiceNumber ? ' · ' + x.invoiceNumber : ''}{x.status === 'Reversed' && <> · <Badge tone="red">Reversed</Badge> {x.reversedReason}</>}</span>
                      <span className="nowrap">{x.status === 'Reversed' ? <s className="muted">{inr(x.amount)}</s> : <b>{inr(x.amount)}</b>}
                        {can(user, 'accounts') && x.status !== 'Reversed' && <button className="btn ghost sm" style={{ marginLeft: 8 }} onClick={() => setModal({ t: 'revpay', pay: x })}>Revoke</button>}
                        {isAdminU(user) && <button className="btn ghost sm danger" style={{ marginLeft: 4 }} onClick={() => setModal({ t: 'delpay', pay: x })}>Delete</button>}</span></li>
                  ))}</ul>
                </details>
              )}
            </Card>
          )}
          {office && p.orderConfirmedAt && <ChangeOrders p={p} user={user} canEdit={can(user, 'sales', 'accounts')} />}
          {can(user, 'sales', 'accounts', 'stores') && p.orderConfirmedAt && <OrderCosts p={p} canEdit={can(user, 'accounts', 'stores', 'projects')} />}
          <QuoteCard p={p} user={user} company={company} setModal={setModal} qTotal={qTotal} compact />
        </div>
      )}
      {!enquiry && tabNow === 'site' && (
        <div className="grid-2">
          {/* SITE READINESS */}
          <Card title={<>Site readiness <Badge>{p.site?.status || 'Not checked'}</Badge></>} actions={can(user, 'projects') && <button className="btn ghost sm" onClick={() => setModal({ t: 'site' })}>Update site status</button>}>
            <ul className="checklist">{SITE_CHECKLIST.map((c) => <li key={c} className={p.site?.checks?.[c] ? 'ok' : ''}>{p.site?.checks?.[c] ? '✓' : '○'} {c}</li>)}</ul>
            {p.site?.notes && <p className="small"><b>Notes:</b> {p.site.notes}</p>}
            {p.site?.at && <p className="muted small">Last checked by {p.site.by} · {fmtDateTime(p.site.at)}</p>}
          </Card>
          {/* MATERIAL */}
          <MaterialCard p={p} user={user} adv={adv} siteReady={siteReady} dispatches={dispatches} pos={pos} setModal={setModal} lock={lock} />
          {/* INSTALLATION */}
          <Card title={<>Installation <Badge>{p.install?.status || 'Not started'}</Badge></>} actions={can(user, 'projects') && <>
            <button className="btn ghost sm" disabled={!!lock(dispatched, 'x')} onClick={() => setModal({ t: 'install' })}>Update progress</button>
            {(installComplete(p) || p.install?.status === 'Completed' || p.install?.handover) && !p.handoverAt && <button className="btn sm" onClick={() => setModal({ t: 'handover' })}>Hand over</button>}
            {p.handoverAt && can(user, 'projects', 'sales', 'service') && <button className={'btn sm' + (p.handoverPack ? ' ghost' : '')} onClick={() => setModal({ t: 'pack' })}>{p.handoverPack ? 'Handover pack ✓' : 'Handover pack'}</button>}
            {p.handoverAt && !p.freeServiceAmcId && can(user, 'projects', 'service') && <button className="btn ghost sm" onClick={() => setModal({ t: 'free' })}>Start free service</button>}
            {p.freeServiceAmcId && <button className="btn ghost sm" onClick={() => go('service/amc/' + p.freeServiceAmcId)}>Free service ({p.freeMonths || ''} months)</button>}
            {p.handoverAt && can(user, 'projects', 'sales', 'service') && <AskRating kind="handover" phone={p.contactPhone} name={p.contactPerson || p.clientName} ctx={{ projectId: p.id, clientId: p.clientId, clientName: p.clientName, what: p.title || '', teamName: p.teamName || '' }} />}
            {p.handoverAt && <button className="btn ghost sm" onClick={() => go('service/amc/new/' + p.id)}>Create AMC</button>}
          </>}>
            <div className="row gap between wrap">
              <span>Site team:</span>
              {can(user, 'projects') ? <Select className="inline-select" options={teamOptions(teams, 'Installation')} placeholder="— Assign team —" value={p.teamId || ''} onChange={(e) => setTeam(e.target.value)} /> : <b>{p.teamName || 'Not assigned'}</b>}
            </div>
            <div className="mt"><ProgressBar value={installPct(p)} tone="green" /><span className="muted small">{installPct(p)}% complete</span></div>
            <PlanChecklist p={p} />
            {!dispatched && <p className="muted small">Stage 1 starts after dispatch 1 reaches the site.</p>}
            {p.handoverAt && <p className="ok-text">Handed over on {fmtDate(p.handoverAt)}{p.handover?.licence ? ' · Lift licence done' : ''}</p>}
          </Card>
          {/* DRAWINGS */}
          <Card title={<>Drawings <Badge>{p.drawing?.status || 'Pending'}</Badge></>} actions={<>
            {can(user, 'drawing') && <button className="btn ghost sm" disabled={!!lock(adv, 'x')} title={lock(adv, 'Unlocks after advance is received') || ''} onClick={() => setModal({ t: 'drawing' })}>+ Upload drawing</button>}
            {can(user, 'drawing', 'sales') && p.drawing?.status === 'Issued' && <button className="btn ghost sm" onClick={approveDrawing}>Approved by client</button>}
          </>}>
            {!adv && can(user, 'drawing') && <p className="muted small">The drawing can be issued once the advance is received.</p>}
            <FileList projectId={p.id} kind="Drawing" canDelete={can(user, 'drawing')} canToggle={can(user, 'drawing', 'sales')} phone={p.contactPhone} clientName={p.contactPerson || p.clientName} />
          </Card>
          {/* FIELD JOBS */}
          <Card title="Field jobs" actions={can(user, 'projects', 'service') && <button className="btn ghost sm" onClick={() => setModal({ t: 'visit' })}>+ Schedule job</button>}>
            {visits.length === 0 ? <p className="muted small">No jobs scheduled</p> : (
              <ul className="list">{[...visits].sort((a, b) => (a.date < b.date ? 1 : -1)).map((v) => (
                <li key={v.id} className="clickable" onClick={() => go('service/visits/' + v.id)}><div><b>{v.title}</b><div className="muted small">{fmtDate(v.date)} · {v.teamName}</div></div><Badge>{v.status}</Badge></li>
              ))}</ul>
            )}
          </Card>
          {office && <OrderLifts p={p} />}
        </div>
      )}

      {(enquiry || tabNow === 'docs') && (
        <div className="grid-2">
        <Card title="Site photos" actions={<PhotoUploader refId={p.id} clientId={p.clientId} projectId={p.id} teamId={p.teamId || null} />}>
          <PhotoGrid refId={p.id} canDelete={can(user, 'projects')} canToggleClient />
        </Card>
        <Card title="Documents" actions={<button className="btn ghost sm" onClick={() => setModal({ t: 'doc' })}>+ Upload</button>}>
          <FileList projectId={p.id} kind="Document" canDelete={can(user, 'sales', 'projects')} canToggle phone={p.contactPhone} clientName={p.contactPerson || p.clientName} />
        </Card>
        </div>
      )}
      {(enquiry || tabNow === 'overview') && (
        <div className="grid-2">
        <Card title="Client & site">
          <dl className="dl">
            <dt>Client</dt><dd><a href={'#/clients/' + p.clientId}>{p.clientName}</a></dd>
            <dt>Contact</dt><dd>{p.contactPerson} {p.contactPhone && <a href={'tel:' + p.contactPhone}>{p.contactPhone}</a>}</dd>
            <dt>Site</dt><dd>{p.siteAddress ? <a href={mapsLink(p.siteAddress)} target="_blank" rel="noreferrer">{p.siteAddress}</a> : '—'}{p.siteState ? `, ${p.siteState}` : ''}</dd>
            <dt>Lift</dt><dd>{p.lifts} × {p.liftSpec?.type} · {p.liftSpec?.capacity} · {p.liftSpec?.stops}</dd>
            <dt>Drive / doors</dt><dd>{p.liftSpec?.drive} · {p.liftSpec?.doorType}</dd>
            <dt>Sales</dt><dd>{p.salesName || '—'}</dd>
            {p.orderRef && <><dt>Client PO</dt><dd>{p.orderRef}</dd></>}
            {p.expectedHandover && <><dt>Target handover</dt><dd className={p.status === 'Order' && daysUntil(p.expectedHandover) < 0 ? 'danger-text' : ''}>{fmtDate(p.expectedHandover)}</dd></>}
          </dl>
        </Card>
        </div>
      )}
      {(enquiry || tabNow === 'site') && <>
      <SurveyCard p={p} user={user} />
      {!enquiry && <DiaryCard p={p} />}
      {!enquiry && <LicenceCard p={p} user={user} />}
      </>}
      {(enquiry || tabNow === 'overview') && <>
      <Card title="Timeline — all teams">
        <div className="composer">
          <textarea rows={2} placeholder="Write an update for the teams on this order" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="row gap between wrap">
            <span className="row gap wrap">
              <label className="check"><input type="checkbox" checked={shareClient} onChange={(e) => setShareClient(e.target.checked)} /> Show to client</label>
              {p.teamId && <label className="check"><input type="checkbox" checked={shareTeam} onChange={(e) => setShareTeam(e.target.checked)} /> Show to site team</label>}
            </span>
            <button className="btn sm" onClick={postNote}>Post</button>
          </div>
        </div>
        <ActivityFeed items={activity} />
      </Card>
      </>}

      {isAdmin && <p className="r"><button className="link danger" onClick={() => setModal({ t: 'delete' })}>Delete this client tab</button></p>}

      {modal?.t === 'quote' && <ProposalForm p={p} onClose={close} />}
      {modal?.t === 'revise' && <ProposalForm p={p} revise onClose={close} />}
      {modal?.t === 'orderEdit' && <ProposalForm p={p} orderEdit onClose={close} />}
      {modal?.t === 'terms' && <OrderTerms p={p} onClose={close} />}
      {modal?.t === 'cancelOrder' && <CancelOrder p={p} user={user} visits={visits} received={received} onClose={close} />}
      {modal?.t === 'restoreOrder' && <RestoreOrder p={p} onClose={close} />}
      {modal?.t === 'cmp' && <Modal title={`${modal.a.refNo} → ${modal.b.refNo}`} onClose={close} footer={<button className="btn ghost" onClick={close}>Close</button>}><DiffList diff={orderDiff(modal.a, modal.b)} /></Modal>}
      {modal?.t === 'printOld' && <ProposalDoc p={{ ...p, ...modal.snap, orderConfirmedAt: null }} onClose={close} />}
      {modal?.t === 'confirm' && <ConfirmOrder p={p} fromRequest={modal.req} onClose={close} onConfirmed={() => setTimeout(() => setModal({ t: 'invite' }), 50)} />}
      {modal?.t === 'invite' && <PortalInvite clientId={p.clientId} project={p} onClose={close} />}
      {modal?.t === 'enq' && <EnquiryStatus p={p} onClose={close} />}
      {modal?.t === 'print' && <ProposalDoc p={p} onClose={close} />}
      {modal?.t === 'delpay' && <DeletePayment payment={modal.pay} onClose={close} />}
      {modal?.t === 'revpay' && <RevokePayment payment={modal.pay} onClose={close} />}
      {modal?.t === 'pay' && <PaymentForm project={p} milestone={modal.milestone} confirmAdvance={modal.confirmAdvance} prefill={modal.prefill} onSaved={modal.req ? () => updateDoc('clientRequests', modal.req.id, { status: 'Done', doneAt: Date.now(), doneBy: me()?.name || '', reply: 'Payment received and recorded. Thank you!' }) : undefined} onClose={close} />}
      {modal?.t === 'invoice' && <InvoiceForm onClose={close}
        initial={{ clientId: p.clientId, projectId: p.id, milestone: modal.i, paid: sum(payments.filter((x) => x.milestone === modal.i && !x.invoiceId), 'amount'), placeOfSupply: p.siteState || '', items: [{ desc: `${modal.m.name} (${modal.m.percent}%) — ${p.title}`, hsn: company.hsnSupply || '', qty: 1, rate: Math.round((num(modal.m.amount) / (1 + orderGstOf(p) / 100)) * 100) / 100 }], gstRate: +orderGstOf(p).toFixed(6) }}
        onSaved={(iid) => updateDoc('projects', p.id, { milestones: p.milestones.map((x, j) => (j === modal.i ? { ...x, invoiceId: iid } : x)) }, p.code)} />}
      {modal?.t === 'drawing' && <FileUpload project={p} kind="Drawing" nextRev={nextRev} onClose={close} onDone={async ({ rev, visibleToClient, shareWithTeam }) => {
        await updateDoc('projects', p.id, { drawing: { ...(p.drawing || {}), status: 'Issued', rev, at: Date.now(), by: me()?.name || '', changeNote: '', log: [...(p.drawing?.log || []), { at: Date.now(), by: me()?.name || '', text: `Rev ${rev} issued${visibleToClient ? ' and shared with the client' : ''}` }] } }, p.code);
        await postActivity({ projectId: p.id, clientId: p.clientId, text: `Drawing Rev ${rev} issued${visibleToClient ? ' — please review and approve' : ''}.`, visibleToClient, teamId: shareWithTeam ? p.teamId || null : null, kind: 'drawing' });
      }} />}
      {modal?.t === 'doc' && <FileUpload project={p} kind="Document" onClose={close} />}
      {modal?.t === 'site' && <SiteForm p={p} onClose={close} />}
      {modal?.t === 'install' && <InstallForm p={p} onClose={close} />}
      {modal?.t === 'handover' && <HandoverModal p={p} onClose={close} />}
      {modal?.t === 'free' && <StartFreeService p={p} onClose={close} />}
      {modal?.t === 'pack' && <HandoverPack p={p} onClose={close} />}
      {modal?.t === 'task' && <TaskForm user={user} project={p} onClose={close} />}
      {modal?.t === 'dispatch' && <DispatchForm preset={{ projectId: p.id, phase: modal.phase || 1 }} onClose={close} />}
      {modal?.t === 'challan' && <PrintDoc kind="Delivery Challan" doc={{ ...modal.doc, address: modal.doc.address || p.siteAddress, phone: modal.doc.phone || p.contactPhone }} company={company} onClose={close} />}
      {modal?.t === 'visit' && <VisitForm initial={{ type: 'Installation Work', clientId: p.clientId, clientName: p.clientName, projectId: p.id, siteAddress: p.siteAddress, contactPhone: p.contactPhone, teamId: p.teamId || '' }} onClose={close} />}
      {modal?.t === 'edit' && <EditOrder p={p} user={user} onClose={close} />}
      {modal?.t === 'delete' && (
        <Modal title="Delete client tab?" onClose={close} footer={<><button className="btn ghost" onClick={close}>Keep</button><button className="btn danger-btn" onClick={() => act(() => deleteDoc('projects', p.id, p.code || p.quoteNo), 'Deleted').then(() => go(enquiry ? 'enquiries' : 'orders'))}>Delete permanently</button></>}>
          <p>This removes <b>{p.title}</b> for {p.clientName}. Invoices, payments and jobs stay in their own lists. This can't be undone.</p>
        </Modal>
      )}
    </div>
  );
}

// Overview tab: the whole order in a few lines — each line opens the tab with the details
function OrderGlance({ p, received, adv, canMoney, onTab }) {
  const bal = num(p.contractValue) - received;
  const m1 = matStatus(p, 1); const m2 = matStatus(p, 2);
  const line = (label, value, tab, tone) => (
    <button type="button" className="glance-row" onClick={() => onTab(tab)}>
      <span className="muted">{label}</span><span className={tone ? tone + '-text' : ''}>{value}</span><span className="glance-go" aria-hidden="true">›</span>
    </button>
  );
  return (
    <Card title="At a glance">
      <div className="glance">
        {canMoney && line('Order value', <b>{inr(p.contractValue)}</b>, 'money')}
        {canMoney && line('Received / balance', <>{inr(received)} · <b>{inr(bal)}</b> due</>, 'money', bal > 0 ? '' : 'ok')}
        {line('Advance', adv ? 'Received' : 'Not received yet', canMoney ? 'money' : 'site', adv ? 'ok' : 'danger')}
        {line('Drawing', p.drawing?.status ? `${p.drawing.status}${p.drawing.rev != null ? ' · Rev ' + p.drawing.rev : ''}` : 'Pending', 'site')}
        {line('Site', p.site?.status || 'Not checked', 'site', p.site?.status === 'Ready' ? 'ok' : '')}
        {line('Dispatch 1', m1 || 'Not requested', 'site', m1 === 'Delivered' ? 'ok' : '')}
        {line('Dispatch 2', m2 || 'Not requested', 'site', m2 === 'Delivered' ? 'ok' : '')}
        {line('Installation', `${installPct(p)}%${p.teamName ? ' · ' + p.teamName : ''}`, 'site', installComplete(p) ? 'ok' : '')}
        {line('Handover', p.handoverAt ? fmtDate(p.handoverAt) : p.expectedHandover ? 'Target ' + fmtDate(p.expectedHandover) : 'Not yet', 'site', p.handoverAt ? 'ok' : p.expectedHandover && daysUntil(p.expectedHandover) < 0 ? 'danger' : '')}
      </div>
    </Card>
  );
}

function QuoteCard({ p, user, setModal, qTotal, compact }) {
  const sales = can(user, 'sales');
  return (
    <Card title={<>Quotation <span className="muted small">{p.quote?.refNo || p.quoteNo}</span></>} className={!compact && qTotal <= 0 ? 'attn-card' : ''} actions={<>
      <button className="btn ghost sm" onClick={() => setModal({ t: 'print' })}>Print / PDF</button>
      {sales && <button className={'btn sm' + (qTotal > 0 || compact ? ' ghost' : '')} onClick={() => setModal({ t: 'quote' })}>{p.orderConfirmedAt ? 'View details' : qTotal > 0 ? 'Edit (same ref)' : 'Enter price'}</button>}
      {sales && p.orderConfirmedAt && <button className="btn sm" onClick={() => setModal({ t: 'orderEdit' })}>Change order details</button>}
    </>}>
      {!compact && p.proposal && (
        <p className="small muted">{p.proposal.origin} {p.proposal.liftKind} · {p.proposal.drive} · {p.proposal.persons} persons / {p.proposal.capacityKg} kg · {p.proposal.floors} · {p.proposal.color} · {p.proposal.door}</p>
      )}
      {!compact && (
        <ul className="list">{(p.quote?.items || []).map((it, i) => <li key={i}><span className="small">{it.desc}</span><span className="nowrap">{num(it.rate) ? `${it.qty} × ${inr(it.rate)}` : <Badge tone="red">Price?</Badge>}</span></li>)}</ul>
      )}
      {p.orderConfirmedAt && num(p.contractValue) > 0 ? (<>
        {/* after the order, the agreed order value counts — not the quoted price */}
        <div className="row between mt"><span className="muted">Order value incl. GST</span><b className="big-num">{inr(p.contractValue)}</b></div>
        <div className="row between small muted"><span>{inr(orderValueEx(p))} + GST {pct(orderGstOf(p))}%</span><span>{inr(num(p.contractValue) - orderValueEx(p))}</span></div>
        {hasAny(user, 'sales', 'accounts') && <div className="row" style={{ justifyContent: 'flex-end', marginTop: 6 }}><button className="btn sm" onClick={() => setModal({ t: 'terms' })}>Edit order value</button></div>}
      </>) : <div className="row between mt"><span className="muted">Total incl. GST</span><b className="big-num">{qTotal > 0 ? inr(qTotal) : '—'}</b></div>}
      {hasAny(user, 'sales', 'accounts') && !p.orderConfirmedAt && <CostingLine p={p} />}
      {!p.orderConfirmedAt && p.status === 'Enquiry' && sales && qTotal > 0 && (
        <div className="row gap mt wrap"><button className="btn ghost sm" onClick={() => setModal({ t: 'revise' })}>Revise → {nextRevRef(p)}</button><span className="muted small">Keeps {p.quote?.refNo || p.quoteNo} as an old version</span></div>
      )}
      {(p.revisions || []).length > 0 && (
        <div className="mt">
          <div className="muted small">Earlier versions</div>
          <ul className="list">{p.revisions.map((r, i) => {
            // the version that came after this one: the next earlier version, or the current quotation
            const nx = p.revisions[i + 1] || { refNo: p.quote?.refNo || p.quoteNo, quote: p.quote || {}, proposal: p.proposal || {}, siteAddress: p.siteAddress, siteCity: p.siteCity };
            return { r, nx, i };
          }).reverse().map(({ r, nx, i }) => (
            <li key={i}><span className="small"><b>{r.refNo}</b> · {fmtDate(r.quote?.date)} · {inr(quoteTotalOf(r.quote))}</span><span className="row gap"><button className="btn ghost sm" onClick={() => setModal({ t: 'cmp', a: r, b: nx })}>What changed in {shortRev(nx.refNo)}</button><button className="btn ghost sm" onClick={() => setModal({ t: 'printOld', snap: r })}>View / print</button></span></li>
          ))}</ul>
        </div>
      )}
      {!p.orderConfirmedAt && p.status === 'Enquiry' && sales && (
        <div className="row gap mt wrap">
          {p.contactPhone && qTotal > 0 && <a className="btn ghost sm" target="_blank" rel="noreferrer" href={waLink(p.contactPhone, waText('quote', { client: p.contactPerson || p.clientName, ref: p.quote?.refNo || p.quoteNo, lift: p.title, amount: inr(qTotal), me: me()?.name || '', company: 'Dee Cee Elevators' }, `Dear ${p.contactPerson || p.clientName}, thank you for your enquiry. Our proposal ${p.quote?.refNo || p.quoteNo} for ${p.title} is ready. I am sharing the PDF with you. — Dee Cee Elevators`))}>Send on WhatsApp</a>}
          <button className="btn sm" disabled={qTotal <= 0} title={qTotal <= 0 ? 'Enter the price first' : ''} onClick={() => setModal({ t: 'confirm' })}>Order confirmed →</button>
        </div>
      )}
      {p.orderConfirmedAt && <p className="muted small">Order confirmed {fmtDate(p.orderConfirmedAt)}{p.orderBy ? ' by ' + p.orderBy : ''}</p>}
    </Card>
  );
}

/* Internal costing — stored separately so clients and other teams can't read it */
function CostingLine({ p }) {
  const c = useDoc('costings', p.id);
  const [edit, setEdit] = useState(null);
  // margin on what the client actually pays (without GST): the order value once confirmed, else the quoted price
  const quotedEx0 = calcTotals(p.quote?.items || [], 0, p.quote?.discount || 0).taxable;
  const quotedEx = p.orderConfirmedAt && num(p.contractValue) > 0 ? orderValueEx(p) : quotedEx0;
  const cost = Number(c?.costing) || 0;
  const margin = cost && quotedEx ? Math.round(((quotedEx - cost) / quotedEx) * 100) : null;
  const save = async () => {
    await act(() => setDoc('costings', p.id, { costing: Math.round(Number(edit) * 100000), quoted: quotedEx, projectId: p.id, clientName: p.clientName }, true, 'Costing'), 'Costing saved');
    setEdit(null);
  };
  return (
    <div className="costing-line">
      <span className="muted small">Planned cost (internal)</span>
      {edit === null ? (
        <span className="row gap">
          <b>{cost ? inr(cost) : '—'}</b>
          {margin !== null && <Badge tone={margin < 10 ? 'red' : margin < 20 ? 'amber' : 'green'}>{margin}% margin</Badge>}
          <button className="link small" onClick={() => setEdit(cost ? String(cost / 100000) : '')}>{cost ? 'Edit' : 'Add'}</button>
        </span>
      ) : (
        <span className="row gap"><input className="mini r" type="number" step="0.01" value={edit} onChange={(e) => setEdit(e.target.value)} placeholder="lakh" autoFocus /><span className="muted small">lakh</span><button className="btn sm" onClick={save}>Save</button><button className="link small" onClick={() => setEdit(null)}>Cancel</button></span>
      )}
    </div>
  );
}

function HandoverModal({ p, onClose }) {
  const ph = p.install?.handover;
  const { f, bind, set } = useForm({ date: ph?.date || today(), licence: false, notes: ph ? `Handed over on site to ${ph.clientName} by ${ph.by}${ph.lifts?.length ? ' — lifts ' + ph.lifts.map((x) => x.code).join(', ') : ''}.` : '', freeMonths: freeMonthsOf(p), startFree: !p.freeServiceAmcId });
  const save = async () => {
    await act(async () => {
      await updateDoc('projects', p.id, { handoverAt: Date.now(), handover: { date: f.date, licence: f.licence, notes: f.notes }, status: 'Completed' }, p.code);
      await autoTicket('handover', p);
      // free maintenance from the handover date shows in Service & AMC
      if (f.startFree && num(f.freeMonths) > 0) await startFreeService({ ...p, handover: { date: f.date } }, f.date, num(f.freeMonths));
      await postActivity({ projectId: p.id, clientId: p.clientId, text: `Lift handed over on ${fmtDate(f.date)}. Thank you for choosing DeeCee Elevators!${f.notes ? ' ' + f.notes : ''}`, visibleToClient: true, teamId: p.teamId || null, kind: 'stage' });
    }, 'Handed over — order completed');
    onClose();
  };
  return (
    <Modal title="Hand over to client" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Complete handover</button></>}>
      <div className="form-grid">
        <Field label="Handover date"><input type="date" {...bind('date')} /></Field>
        <Field label="Notes" span={2}><textarea rows={2} {...bind('notes')} placeholder="What was handed over to the client" /></Field>
      </div>
      <label className="check"><input type="checkbox" checked={f.licence} onChange={(e) => set('licence', e.target.checked)} /> Lift licence / inspection done</label>
      <h4 className="section-title">Free maintenance</h4>
      <div className="form-grid">
        <Field label="Free months (from the handover date)" hint="As written on the quotation — change it if the deal was different"><input type="number" min="0" {...bind('freeMonths')} /></Field>
      </div>
      {num(f.freeMonths) > 0 && <label className="check"><input type="checkbox" checked={f.startFree} onChange={(e) => set('startFree', e.target.checked)} /> Add the free service to Service & AMC — {f.freeMonths} months, until {fmtDate(addDays(addMonths(f.date, num(f.freeMonths)), -1))}</label>}
      {p.freeServiceAmcId && <p className="muted small">Free service is already in Service & AMC for this order.</p>}
    </Modal>
  );
}

/* Changes the client asked for after the order — what changed, when, who, and why */
function OrderChanges({ p }) {
  const [open, setOpen] = useState(false);
  const list = [...p.orderChanges].reverse();
  return (
    <Card title={<>Changed after order <Badge tone="amber">{p.orderChanges.length}</Badge></>} actions={<button className="btn ghost sm" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show all'}</button>}>
      <ul className="list oc-list">{(open ? list : list.slice(0, 1)).map((c, i) => (
        <li key={i}><div className="grow">
          <div className="small muted">{fmtDateTime(c.at)} · {c.by}{c.reason ? ' · ' + c.reason : ''}</div>
          <ul className="oc-changes">{c.changes.map((d, j) => <li key={j}><b>{d.label}:</b> <span className="muted">{d.from}</span> → {d.to}</li>)}</ul>
        </div></li>
      ))}</ul>
    </Card>
  );
}

/* Order value, client PO no., target date, team and payment stages — after the order */
function OrderTerms({ p, onClose }) {
  const teams = useCol('teams');
  const pays = useCol('payments', [['projectId', '==', p.id]]);
  const qt = quoteTotal(p);
  const [money, setMoney] = useState({ base: orderValueEx(p), gst: Math.round(num(p.contractValue) - orderValueEx(p)) });
  const [f, setF] = useState({ orderRef: p.orderRef || '', expectedHandover: p.expectedHandover || '', teamId: p.teamId || '', reason: '', milestones: (p.milestones || []).map((m) => ({ ...m })) });
  const stagePct = sum(f.milestones, 'percent'); // (named so it does not hide the pct() helper — that crashed saving)
  const paidOn = (i) => sum(pays.filter((x) => x.milestone === i), 'amount');
  const setM = (i, k, v) => setF((s) => ({ ...s, milestones: s.milestones.map((m, j) => (j === i ? { ...m, [k]: v } : m)) }));
  const save = () => act(async () => {
    const om = orderMoneyFields(money.base, money.gst);
    const value = om.contractValue;
    if (om.orderBase <= 0) throw new Error('Enter the order amount');
    if (f.milestones.length && Math.round(stagePct) !== 100) throw new Error('Payment stages must add up to 100%');
    const milestones = f.milestones.map((m) => ({ ...m, percent: num(m.percent), amount: Math.round((value * num(m.percent)) / 100) }));
    const team = teams.find((t) => t.id === f.teamId);
    const changes = [];
    if (value !== num(p.contractValue)) changes.push({ k: 'value', label: 'Order value', from: inr(p.contractValue), to: inr(value) });
    if (om.orderGstAmt !== Math.round(num(p.contractValue) - orderValueEx(p))) changes.push({ k: 'gst', label: 'GST', from: inr(num(p.contractValue) - orderValueEx(p)) + ` (${pct(orderGstOf(p))}%)`, to: inr(om.orderGstAmt) + ` (${pct(om.orderGst)}%)` });
    if ((f.orderRef || '') !== (p.orderRef || '')) changes.push({ k: 'po', label: 'Client PO no.', from: p.orderRef || '—', to: f.orderRef || '—' });
    if ((f.expectedHandover || '') !== (p.expectedHandover || '')) changes.push({ k: 'target', label: 'Target handover', from: p.expectedHandover ? fmtDate(p.expectedHandover) : '—', to: f.expectedHandover ? fmtDate(f.expectedHandover) : '—' });
    if ((f.teamId || '') !== (p.teamId || '')) changes.push({ k: 'team', label: 'Installation team', from: p.teamName || '—', to: team?.name || '—' });
    if (JSON.stringify((p.milestones || []).map((m) => [m.name, num(m.percent)])) !== JSON.stringify(milestones.map((m) => [m.name, m.percent]))) changes.push({ k: 'stages', label: 'Payment stages', from: (p.milestones || []).map((m) => `${m.name} ${m.percent}%`).join(', '), to: milestones.map((m) => `${m.name} ${m.percent}%`).join(', ') });
    if (!changes.length) return;
    const entry = { at: Date.now(), by: me()?.name || '', reason: f.reason.trim(), changes };
    await updateDoc('projects', p.id, { ...om, orderRef: f.orderRef, expectedHandover: f.expectedHandover, teamId: f.teamId || null, teamName: team?.name || '', milestones, orderChanges: [...(p.orderChanges || []), entry] }, p.code);
    if ((f.teamId || '') !== (p.teamId || '')) await restampTeam(p.id, f.teamId || null); // the new team's phones can see this site
    await postActivity({ projectId: p.id, clientId: p.clientId, text: 'Order terms changed: ' + changes.map((d) => `${d.label} ${d.from} → ${d.to}`).join('; ') + (entry.reason ? ` (${entry.reason})` : '') + '.', visibleToClient: changes.some((d) => ['value', 'target'].includes(d.k)), kind: 'stage' });
  }, 'Order updated').then(onClose);
  return (
    <Modal title={'Order value & terms — ' + (p.code || '')} wide onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Save</button></>}>
      <OrderAmount value={money} onChange={setMoney} />
      {qt > 0 && Math.round(qt) !== money.base + money.gst && <p className="muted small">Quotation total is {inr(qt)} · <button className="link" onClick={() => { const t = calcTotals(p.quote?.items || [], p.quote?.gstRate ?? 18, p.quote?.discount || 0); setMoney({ base: Math.round(t.taxable), gst: Math.round(t.gst) }); }}>use the quotation’s amounts</button></p>}
      <div className="form-grid">
        <Field label="Client PO no."><input value={f.orderRef} onChange={(e) => setF((s) => ({ ...s, orderRef: e.target.value }))} /></Field>
        <Field label="Target handover"><input type="date" value={f.expectedHandover} onChange={(e) => setF((s) => ({ ...s, expectedHandover: e.target.value }))} /></Field>
        <Field label="Installation team"><Select options={teams.map((t) => ({ value: t.id, label: t.name }))} placeholder="— Not yet —" value={f.teamId} onChange={(e) => setF((s) => ({ ...s, teamId: e.target.value }))} /></Field>
      </div>
      {f.milestones.length > 0 && (<>
        <span className="field-label">Payment stages ({stagePct}%)</span>
        <table className="mini-table"><tbody>{f.milestones.map((m, i) => (
          <tr key={i}><td><input value={m.name} onChange={(e) => setM(i, 'name', e.target.value)} /></td>
            <td style={{ width: 90 }}><input type="number" value={m.percent} onChange={(e) => setM(i, 'percent', e.target.value)} /></td>
            <td className="r" style={{ width: 130 }}>{inr(Math.round(((money.base + money.gst) * num(m.percent)) / 100))}</td>
            <td className="small muted" style={{ width: 160 }}>{paidOn(i) > 0 ? `${inr(paidOn(i))} received` : m.invoiceId ? 'invoiced' : ''}</td></tr>
        ))}</tbody></table>
        {f.milestones.some((m, i) => (paidOn(i) > 0 || m.invoiceId) && Math.round(((money.base + money.gst) * num(m.percent)) / 100) !== m.amount) && <Note tone="amber">A stage that is already invoiced or paid changes amount — check its invoice in Billing.</Note>}
      </>)}
      <Field label="Why is it changing?"><input value={f.reason} onChange={(e) => setF((s) => ({ ...s, reason: e.target.value }))} placeholder="e.g. client added one more stop" /></Field>
      <p className="muted small">For extra work after the order, a change order (below on this tab) adds a separate payment stage and needs the client's approval. Use this for corrections and agreed changes.</p>
    </Modal>
  );
}

function EditOrder({ p, user, onClose }) {
  const staff = useCol('staff');
  const { f, bind } = useForm({ siteAddress: p.siteAddress || '', siteState: p.siteState || '', contactPerson: p.contactPerson || '', contactPhone: p.contactPhone || '', expectedHandover: p.expectedHandover || '', salesBy: p.salesBy || '', status: p.status,
    source: p.enquiry?.source || '', referredBy: p.enquiry?.referredBy || (p.enquiry?.source === 'Architect / Builder' ? p.proposal?.architect || '' : ''), referredPhone: p.enquiry?.referredPhone || '' });
  const isRef = ['Referral', 'Architect / Builder'].includes(f.source);
  const save = async () => {
    if (f.source === 'Referral' && !f.referredBy.trim()) return act(async () => { throw new Error('Enter who referred this client'); });
    const sales = staff.find((s) => s.id === f.salesBy);
    const { source, referredBy, referredPhone, ...rest } = f;
    // keep everything else on the enquiry (status, follow-up, notes…) — only the source / referral change here
    const enquiry = { ...(p.enquiry || {}), source, referredBy: referredBy.trim(), referredPhone: referredPhone.trim() };
    // the architect named here is the same one printed on the quotation
    const proposal = source === 'Architect / Builder' && p.proposal ? { proposal: { ...p.proposal, architect: referredBy.trim() } } : {};
    await act(() => updateDoc('projects', p.id, { ...rest, enquiry, ...proposal, salesName: sales?.name || p.salesName || '' }, p.code || p.quoteNo), 'Saved');
    onClose();
  };
  return (
    <Modal title="Edit details" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Save</button></>}>
      <div className="form-grid">
        <Field label="Site address" span={2}><input {...bind('siteAddress')} /></Field>
        <Field label="Site state (GST)"><Select options={STATE_NAMES} {...bind('siteState')} /></Field>
        <Field label="Target handover"><input type="date" {...bind('expectedHandover')} /></Field>
        <Field label="Site contact person"><input {...bind('contactPerson')} /></Field>
        <Field label="Site contact phone"><input {...bind('contactPhone')} /></Field>
        <Field label="Sales person"><Select options={staff.map((s) => ({ value: s.id, label: s.name }))} {...bind('salesBy')} /></Field>
        <Field label="Enquiry source"><Select options={LEAD_SOURCES.includes(f.source) || !f.source ? LEAD_SOURCES : [f.source, ...LEAD_SOURCES]} placeholder="— not set —" {...bind('source')} /></Field>
        {isRef && <Field label={f.source === 'Referral' ? 'Referred by *' : 'Architect / builder name'}><input {...bind('referredBy')} placeholder={f.source === 'Referral' ? 'Name of the person who referred this client' : 'Name of the architect or builder'} /></Field>}
        {isRef && <Field label="Their phone (optional)"><input {...bind('referredPhone')} inputMode="tel" placeholder="10-digit mobile number" /></Field>}
        {isAdminU(user) && p.status !== 'Enquiry' && p.status !== 'Lost' && <Field label="Status"><Select options={['Order', 'On Hold', 'Completed', ...(p.status === 'Cancelled' ? ['Cancelled'] : [])]} placeholder={false} {...bind('status')} /></Field>}
      </div>
    </Modal>
  );
}
