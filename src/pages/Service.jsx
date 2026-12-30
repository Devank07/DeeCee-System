import { WebProblems } from './WebRequests';
import { ClientNo, Phone } from '../clientRef';
import { AskRating } from './Ratings';
import { LiftRegister } from './Lifts';
import { TaskForm, LinkedTickets, ticketTypesOf, repeatLabel, closeTicketsOf } from './Team';
import { Icon } from '../icons';
import { AmcBillsDue, LicenceList, AMC_BILLING } from './Reminders';
import { freeMonthsOf } from '../proposal';
import React, { useState } from 'react';
import { useCol, useDoc, PageHeader, Card, DataTable, Modal, Field, Select, useForm, act, go, Badge, Tabs, Stat, PhotoGrid, Empty, Note, useSettings, toast } from '../ui';
import { addDoc, updateDoc, deleteDoc, nextNumber, postActivity, getOne, me, queryOnce } from '../data';
import { COMPLAINT_STATUSES, PRIORITIES, AMC_TYPES, AMC_CHECKLIST } from '../constants';
import { inr, fmtDate, fmtDateTime, today, addDays, addMonths, daysUntil, waLink, sum, addrLine, num } from '../utils';
import { VisitForm, InvoiceForm, teamOptions } from './shared';
import { hasAny, isAdminU } from '../roles';

const OPEN_C = ['Open', 'Assigned', 'In Progress'];

export default function Service({ user, params }) {
  const [tab, id, extra] = params;
  const t = ['amc', 'renewals', 'visits', 'licences', 'lifts'].includes(tab) ? tab : 'complaints';
  const qrNew = useCol('liftReports', [['status', '==', 'New']]);
  const openC = useCol('complaints', [['status', 'in', OPEN_C]], true, { office: true });
  const amcs = useCol('amcs', [], true, { office: true });
  const todayJobs = useCol('visits', [['date', '==', today()]], true, { office: true });
  const activeAmc = amcs.filter((a) => a.status === 'Active' && daysUntil(a.end) >= 0);
  const renewDue = amcs.filter(renewalDue).length;
  return (
    <div className="page">
      <PageHeader title="Service & AMC" sub="Breakdowns, maintenance contracts and team visits" />
      <div className="stats">
        <Stat label="Open complaints" value={openC.length} sub={`${openC.filter((c) => c.priority?.startsWith('Critical')).length} critical · ${openC.filter((c) => c.status === 'Open').length} not assigned`} tone={openC.length ? 'amber' : ''} onClick={() => go('service/complaints')} />
        <Stat label="Active AMCs" value={activeAmc.length} sub={inr(sum(activeAmc, 'value')) + ' / yr'} onClick={() => go('service/amc')} />
        <Stat label="Renewals due (30 d)" value={amcs.filter((a) => a.status === 'Active' && daysUntil(a.end) <= 30).length} tone="amber" onClick={() => go('service/renewals')} />
        <Stat label="Jobs today" value={todayJobs.length} sub={`${todayJobs.filter((v) => v.status === 'Done').length} done`} onClick={() => go('service/visits')} />
      </div>
      <Tabs value={t} onChange={(k) => go('service/' + k)} tabs={[{ key: 'complaints', label: 'Complaints' }, { key: 'amc', label: 'AMC contracts' }, { key: 'renewals', label: `Renewals${renewDue ? ' (' + renewDue + ')' : ''}` }, { key: 'visits', label: 'Field jobs' }, { key: 'lifts', label: `Lift register${qrNew.length ? ' (' + qrNew.length + ' new)' : ''}` }, { key: 'licences', label: 'Lift licences' }]} />
      {t === 'complaints' && <WebProblems />}
      {t === 'complaints' && <Complaints openId={id} user={user} />}
      {t === 'amc' && <Amcs rows={amcs} openId={id} newFromProject={id === 'new' ? extra : null} user={user} />}
      {t === 'renewals' && <Renewals amcs={amcs} user={user} />}
      {t === 'visits' && <Visits openId={id} user={user} />}
      {t === 'licences' && <LicenceList />}
      {t === 'lifts' && <LiftRegister user={user} openId={id} />}
    </div>
  );
}

/* ---------------- AMC RENEWALS ----------------
   Contracts ending in the next 60 days (or ended in the last 60 and not renewed): the renewal offer goes on WhatsApp
   with the new price, the follow-up is booked by itself, and Renew opens the new contract filled in. */
const renewalDue = (a) => a.status === 'Active' && daysUntil(a.end) <= 60 && daysUntil(a.end) >= -60 && !a.renewal?.lost;
const roundUp = (v) => Math.ceil(v / 100) * 100;
function Renewals({ amcs, user }) {
  const company = useSettings();
  const clients = useCol('clients');
  const inc = Number(company.amcIncrease ?? 5);
  const [renew, setRenew] = useState(null);
  const [lostFor, setLostFor] = useState(null);
  const [why, setWhy] = useState('');
  const canWrite = hasAny(user, 'service', 'accounts', 'sales');
  const rows = amcs.filter(renewalDue).sort((a, b) => a.end.localeCompare(b.end));
  const lost = amcs.filter((a) => a.renewal?.lost && daysUntil(a.end) >= -120);
  const newVal = (a) => a.renewal?.offer || (a.free ? num(a.afterFree?.amcWithout) || num(a.afterFree?.amcComp) : roundUp(num(a.value) * (1 + inc / 100)));
  const msg = (a, c) => {
    const n = (a.renewal?.offers || []).length;
    const ended = daysUntil(a.end) < 0;
    const who = c?.contactPerson || c?.name || a.clientName;
    const base = a.free
      ? `Dear ${who}, the free maintenance period of your lift${a.lifts > 1 ? 's' : ''} (${a.freeMonths || 12} months from handover) ${ended ? 'ended on' : 'ends on'} ${fmtDate(a.end)}.`
      : `Dear ${who}, your lift maintenance contract (AMC ${a.number}, ${a.lifts} lift${a.lifts > 1 ? 's' : ''}) ${ended ? 'ended on' : 'ends on'} ${fmtDate(a.end)}.`;
    const comp = a.free && num(a.afterFree?.amcComp) && num(a.afterFree?.amcComp) !== newVal(a) ? ` (comprehensive AMC: ${inr(a.afterFree.amcComp)} + GST)` : '';
    const offer = newVal(a) ? ` To keep regular maintenance and priority breakdown support, the AMC for the next year is ${inr(newVal(a))} + GST${a.free ? comp : ` (${a.type})`}.` : ' Please let us know and we will send you our AMC offer.';
    const end = n === 0 ? (a.free ? ' Shall we start the AMC? Just reply YES and we will send the contract.' : ' Shall we renew it? Just reply YES and we will send the contract.') : ended ? ' Without AMC, breakdown visits are charged separately — please let us know so we can continue the service.' : ' Just a reminder — reply YES to renew.';
    return base + offer + end + ` — ${me()?.name ? me().name.split(' ')[0] + ', ' : ''}${company.letterName || company.name || 'Dee Cee Elevators'}`;
  };
  const logOffer = (a) => act(() => updateDoc('amcs', a.id, { renewal: { ...(a.renewal || {}), offer: newVal(a), offers: [...(a.renewal?.offers || []), { at: Date.now(), by: me()?.name || '' }], nextDate: addDays(today(), (a.renewal?.offers || []).length ? 7 : 5) } }, a.number), 'Offer sent — next reminder booked');
  return (
    <>
      <Card title={<>AMC renewals <Badge tone={rows.length ? 'amber' : 'green'}>{rows.length}</Badge></>} actions={<span className="muted small">New price = old + {inc}% (Settings → Company)</span>}>
        {rows.length === 0 ? <p className="muted small">No contracts ending in the next 60 days.</p> : (
          <div className="fu-list">{rows.map((a) => {
            const c = clients.find((x) => x.id === a.clientId);
            const d = daysUntil(a.end);
            const offers = a.renewal?.offers || [];
            const due = !a.renewal?.nextDate || a.renewal.nextDate <= today();
            return (
              <div key={a.id} className={'fu-row' + (d < 0 ? ' late' : '')}>
                <div className="fu-main">
                  <button className="link" onClick={() => go('service/amc/' + a.id)}><b>{a.clientName}</b></button> <span className="muted small">{a.number} · {a.type} · {a.lifts} lift{a.lifts > 1 ? 's' : ''}</span>
                  <div className="small">{d < 0 ? <span className="danger-text">Ended {fmtDate(a.end)} ({-d} days ago)</span> : <>Ends {fmtDate(a.end)} <span className="muted">· in {d} days</span></>} · {a.free ? <>free service → AMC <b>{newVal(a) ? inr(newVal(a)) : 'price to set'}</b></> : <>now {inr(a.value)} → <b>{inr(newVal(a))}</b></>}</div>
                  <div className="muted small">{offers.length ? `Offer sent ${offers.length}× · last ${fmtDate(offers[offers.length - 1].at)}${a.renewal?.nextDate ? ' · next reminder ' + fmtDate(a.renewal.nextDate) : ''}` : 'Offer not sent yet'}</div>
                </div>
                {canWrite && <div className="fu-acts">
                  {c?.phone && <a className={'btn sm ' + (due ? 'wa-btn' : 'ghost')} href={waLink(c.phone, msg(a, c))} target="_blank" rel="noreferrer" onClick={() => logOffer(a)}>{offers.length ? 'Remind on WhatsApp' : 'Send renewal offer'}</a>}
                  {!c?.phone && <span className="muted small">No phone on the client</span>}
                  <button className="btn sm" onClick={() => setRenew(a)}>Renew</button>
                  <button className="btn ghost sm" onClick={() => { setLostFor(a); setWhy(''); }}>Not renewing</button>
                </div>}
              </div>
            );
          })}</div>
        )}
      </Card>
      {lost.length > 0 && <Card title="Not renewing (last 4 months)">
        {lost.map((a) => <div key={a.id} className="row between small lb-job"><span><b>{a.clientName}</b> · {a.number} · ended {fmtDate(a.end)}</span><span className="muted">{a.renewal.lostReason || '—'} {canWrite && <button className="link small" onClick={() => act(() => updateDoc('amcs', a.id, { renewal: { ...a.renewal, lost: false } }, a.number), 'Back in renewals')}>Undo</button>}</span></div>)}
      </Card>}
      {renew && <AmcForm initial={{ clientId: renew.clientId, projectId: renew.projectId || null, siteAddress: renew.siteAddress, lifts: renew.lifts, liftIds: renew.liftIds || [], liftCodes: renew.liftCodes || [], type: renew.free ? 'Non-Comprehensive' : renew.type, value: newVal(renew) || '', visitsPerYear: renew.visitsPerYear, start: addDays(renew.end, 1), renewedFrom: renew.id }} onClose={() => setRenew(null)} />}
      {lostFor && <Modal title={'Not renewing — ' + lostFor.clientName} onClose={() => setLostFor(null)} footer={<><button className="btn ghost" onClick={() => setLostFor(null)}>Cancel</button><button className="btn" onClick={() => act(() => updateDoc('amcs', lostFor.id, { renewal: { ...(lostFor.renewal || {}), lost: true, lostReason: why.trim(), lostAt: Date.now() } }, lostFor.number), 'Saved').then(() => setLostFor(null))}>Save</button></>}>
        <Field label="Why?"><Select options={['Price too high', 'Went to another company', 'Building maintains it themselves', 'Lift not in use', 'No reply', 'Other']} placeholder="— choose —" value={why} onChange={(e) => setWhy(e.target.value)} /></Field>
        <p className="muted small">The contract stays as it is; it just leaves the renewals list. Undo any time.</p>
      </Modal>}
    </>
  );
}

/* ---------------- COMPLAINTS ---------------- */
function Complaints({ openId, user }) {
  const [filter, setFilter] = useState('Open');
  const filters = filter === 'Open' ? [['status', 'in', OPEN_C]] : filter === 'All' ? [['reportedAt', '>=', Date.now() - 365 * 86400000]] : [['status', '==', filter === 'NoTeam' ? 'Open' : filter]];
  const rows = useCol('complaints', filters, true, filter === 'All' ? { orderBy: ['reportedAt', 'desc'], office: true } : { office: true });
  const [create, setCreate] = useState(false);
  const pr = (p) => PRIORITIES.indexOf(p);
  return (
    <>
      <div className="chips">
        {['Open', ...COMPLAINT_STATUSES.map((x) => (x === 'Open' ? 'NoTeam' : x)), 'All'].map((s) => <button key={s} className={'chip' + (filter === s ? ' on' : '')} onClick={() => setFilter(s)}>{s === 'Open' ? 'All open' : s === 'NoTeam' ? 'No team yet' : s === 'All' ? 'Last 12 months' : s}</button>)}
        <span className="spacer" />
        <button className="btn" onClick={() => setCreate(true)}>+ Log complaint</button>
      </div>
      <Card pad={false}>
        <DataTable
          empty={{ icon: 'tasks', title: 'No complaints here', children: 'Complaints from calls and from the client portal show up here with their priority.' }}
          csvName="complaints" rows={rows} onRow={(r) => go('service/complaints/' + r.id)} initialSort={{ key: 'priority', desc: true }}
          columns={[
            { mobile: 'sub', key: 'number', label: 'No.', render: (r) => <><b>{r.number}</b><div className="muted small">{fmtDateTime(r.reportedAt)}</div></>, csv: (r) => r.number },
            { mobile: 'title', key: 'clientName', label: 'Client / Lift', render: (r) => <>{r.clientName} <ClientNo projectId={r.projectId} clientId={r.clientId} /><div className="muted small">{r.liftRef}{r.contactPhone ? ' · ' + r.contactPhone : ''}</div></>, csv: (r) => r.clientName + ' / ' + (r.liftRef || '') },
            { key: 'issue', label: 'Issue' },
            { key: 'priority', label: 'Priority', render: (r) => <Badge tone={pr(r.priority) >= 2 ? 'red' : pr(r.priority) === 1 ? 'blue' : 'grey'}>{r.priority}</Badge>, sortValue: (r) => pr(r.priority), csv: (r) => r.priority },
            { key: 'teamName', label: 'Team', value: (r) => r.teamName || '—' },
            { key: 'status', label: 'Status', render: (r) => <Badge>{r.status}</Badge>, csv: (r) => r.status },
          ]}
        />
      </Card>
      {create && <ComplaintForm onClose={() => setCreate(false)} />}
      {openId && <ComplaintView key={openId} id={openId} user={user} onClose={() => go('service/complaints')} />}
    </>
  );
}

export function ComplaintForm({ onClose, initial = {}, onSaved }) {
  const clients = useCol('clients');
  const amcs = useCol('amcs');
  const { f, bind, setF } = useForm({ priority: 'Normal', reportedVia: 'Phone', liftRef: '', issue: '', ...initial });
  const lifts = useCol('lifts', [['clientId', '==', f.clientId || '_']], !!f.clientId);
  const save = async () => {
    if (!f.clientId || !f.issue) return act(async () => { throw new Error('Client and issue are required'); });
    const c = clients.find((x) => x.id === f.clientId);
    const lift = lifts.find((x) => x.id === f.liftId);
    const a = amcs.find((x) => x.clientId === f.clientId && x.status === 'Active' && (!lift?.projectId || !x.projectId || x.projectId === lift.projectId));
    const number = await nextNumber('CMP');
    await act(async () => {
      const id = await addDoc('complaints', { ...f, number, clientName: c?.name, contactPhone: f.contactPhone || c?.phone || '', amcId: a?.id || null, projectId: lift?.projectId || a?.projectId || null, siteAddress: f.siteAddress || (lift ? [lift.address, lift.city].filter(Boolean).join(', ') : ''), status: 'Open', teamId: null, assignedTo: null, reportedAt: Date.now() }, number);
      await postActivity({ clientId: f.clientId, projectId: a?.projectId || null, text: `Complaint ${number} logged: ${f.issue}`, visibleToClient: true, kind: 'service' });
      if (onSaved) await onSaved(id);
      go('service/complaints/' + id);
    }, 'Complaint logged');
    onClose();
  };
  return (
    <Modal title="Log complaint / breakdown" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Save</button></>}>
      <div className="form-grid">
        <Field label="Client *" span={2}><Select options={clients.map((c) => ({ value: c.id, label: c.name }))} {...bind('clientId')} /></Field>
        <Field label="Which lift">{lifts.length ? <Select options={lifts.map((l) => ({ value: l.id, label: l.code + (l.name ? ' · ' + l.name : '') }))} placeholder="— Not sure —" value={f.liftId || ''} onChange={(e) => { const l = lifts.find((x) => x.id === e.target.value); setF((s) => ({ ...s, liftId: l?.id || null, liftRef: l ? l.code + (l.name ? ' · ' + l.name : '') : '' })); }} />
          : <input {...bind('liftRef')} placeholder="Which lift, if the client has more than one" />}</Field>
        <Field label="Priority"><Select options={PRIORITIES} placeholder={false} {...bind('priority')} /></Field>
        <Field label="Issue *" span={2}><textarea rows={3} {...bind('issue')} /></Field>
        <Field label="Site contact phone"><input {...bind('contactPhone')} /></Field>
        <Field label="Reported via"><Select options={['Phone', 'WhatsApp', 'Email', 'Client Portal', 'QR sticker', 'Website', 'Technician']} placeholder={false} {...bind('reportedVia')} /></Field>
      </div>
      {f.clientId && !amcs.some((a) => a.clientId === f.clientId && a.status === 'Active' && daysUntil(a.end) >= 0) && <Note tone="red">This client has no active AMC — the visit may be chargeable.</Note>}
    </Modal>
  );
}

function ComplaintView({ id, user, onClose }) {
  const c = useDoc('complaints', id);
  const visits = useCol('visits', [['complaintId', '==', id]]);
  const [schedule, setSchedule] = useState(false);
  const [status, setStatus] = useState(null);
  const [resolution, setResolution] = useState(null);
  const [del, setDel] = useState(false);
  const [ticket, setTicket] = useState(false);
  const company = useSettings();
  const cl = useDoc('clients', c?.clientId || null);
  if (!c) return null;
  const st = status ?? c.status;
  const res = resolution ?? c.resolution ?? '';
  const save = async () => {
    const patch = { status: st, resolution: res };
    if (['Resolved', 'Closed'].includes(st) && !c.resolvedAt) patch.resolvedAt = Date.now();
    let n = 0;
    await act(async () => {
      await updateDoc('complaints', c.id, patch, c.number);
      if (st !== c.status) await postActivity({ clientId: c.clientId, projectId: c.projectId || null, text: `Complaint ${c.number} is now ${st}${res && st === 'Resolved' ? ': ' + res : ''}.`, visibleToClient: true, kind: 'service' });
      // its tickets close with it, so nobody is left with work that is already finished
      if (['Resolved', 'Closed'].includes(st) && !['Resolved', 'Closed'].includes(c.status)) n = await closeTicketsOf('complaintId', c.id, `complaint ${c.number} ${st.toLowerCase()}${res ? ': ' + res : ''}`);
    }, 'Complaint updated');
    if (n) toast(`${n} ticket${n > 1 ? 's' : ''} closed with it`);
    onClose();
  };
  return (
    <>
      <Modal title={`${c.number} · ${c.clientName}`} onClose={onClose}
        footer={<>
          {isAdminU(user) && (del ? <button className="btn danger-btn" onClick={() => act(() => deleteDoc('complaints', c.id, c.number), 'Deleted').then(onClose)}>Confirm delete</button> : <button className="btn ghost danger" onClick={() => setDel(true)}>Delete</button>)}
          <span className="spacer" />
          {c.contactPhone && <a className="btn ghost" target="_blank" rel="noreferrer" href={waLink(c.contactPhone, `Dear Sir/Madam, your complaint ${c.number} has been registered with DeeCee Elevators.${c.teamName ? ` Our ${c.teamName} will attend.` : ' We will assign a team shortly.'}`)}>WhatsApp client</a>}
          <button className="btn ghost" onClick={() => setTicket(true)}>Make ticket</button>
          <button className="btn ghost" onClick={() => setSchedule(true)}>Assign team & schedule visit</button>
          <button className="btn" onClick={save}>Save</button>
        </>}>
        <dl className="dl">
          <dt>Lift</dt><dd>{c.liftRef || '—'}</dd>
          <dt>Issue</dt><dd>{c.issue}</dd>
          <dt>Priority</dt><dd><Badge>{c.priority}</Badge></dd>
          <dt>Reported</dt><dd>{fmtDateTime(c.reportedAt)} via {c.reportedVia}</dd>
          <dt>Contact</dt><dd>{c.contactPhone ? <a href={'tel:' + c.contactPhone}>{c.contactPhone}</a> : '—'}</dd>
          <dt>Team</dt><dd>{c.teamName || <span className="danger-text">Not assigned</span>}</dd>
          <dt>AMC</dt><dd>{c.amcId ? <a href={'#/service/amc/' + c.amcId}>Under AMC</a> : <span className="danger-text">No AMC</span>}</dd>
          {c.resolvedAt && <><dt>Resolved</dt><dd>{fmtDateTime(c.resolvedAt)} ({Math.round((c.resolvedAt - c.reportedAt) / 3600000)} h) <AskRating kind="service" phone={c.contactPhone} name={c.contactPerson || c.clientName} ctx={{ complaintId: c.id, projectId: c.projectId || null, clientId: c.clientId, clientName: c.clientName, what: c.number + (c.issue ? ' — ' + String(c.issue).slice(0, 80) : ''), teamName: c.teamName || '' }} /></dd></>}
        </dl>
        <div className="form-grid">
          <Field label="Status"><Select options={COMPLAINT_STATUSES} placeholder={false} value={st} onChange={(e) => setStatus(e.target.value)} /></Field>
          <Field label="Resolution / action taken" span={2}><textarea rows={2} value={res} onChange={(e) => setResolution(e.target.value)} /></Field>
        </div>
        {visits.length > 0 && <><h4 className="section-title">Visits</h4><ul className="list">{visits.map((v) => <li key={v.id} className="clickable" onClick={() => go('service/visits/' + v.id)}><span>{fmtDate(v.date)} · {v.teamName}</span><Badge>{v.status}</Badge></li>)}</ul></>}
        {visits.map((v) => <PhotoGrid key={v.id} refId={v.id} />)}
        <LinkedTickets field="complaintId" id={c.id} />
      </Modal>
      {/* one tap: the complaint becomes a ticket for a technician, already filled in */}
      {ticket && <TaskForm user={user} onClose={() => setTicket(false)} initial={{
        type: 'Breakdown attend', title: `${c.number}: ${c.issue}`, clientId: c.clientId, clientName: c.clientName, phone: c.contactPhone || '',
        address: c.siteAddress || addrLine(cl?.address, cl?.city), complaintId: c.id, liftId: c.liftId || null, projectId: c.projectId || null, priority: c.priority?.startsWith('Critical') || c.priority === 'High' ? 'High' : 'Normal', due: today(),
        checklist: (ticketTypesOf(company).find((y) => y.name === 'Breakdown attend')?.steps || []).map((t2) => ({ t: t2, done: false })),
        needPhoto: true, needSign: true,
      }} />}
      {schedule && <VisitForm initial={{ type: 'Breakdown / Complaint', clientId: c.clientId, clientName: c.clientName, complaintId: c.id, amcId: c.amcId || '', projectId: c.projectId || '', contactPhone: c.contactPhone, title: `${c.number}: ${c.issue}`.slice(0, 80), date: today(), teamId: c.teamId || '' }} onClose={() => setSchedule(false)} />}
    </>
  );
}

/* ---------------- AMC ---------------- */
const amcState = (a) => (a.status !== 'Active' ? a.status : daysUntil(a.end) < 0 ? 'Expired' : daysUntil(a.end) <= 30 ? 'Expiring' : 'Active');

function Amcs({ rows, openId, newFromProject, user }) {
  const [create, setCreate] = useState(null);
  const fromProject = useDoc('projects', newFromProject || null);
  const open = openId && openId !== 'new' && rows.find((a) => a.id === openId);
  const canWrite = hasAny(user, 'service');
  return (
    <>
      <AmcBillsDue user={user} compact />
      <div className="chips"><span className="spacer" />{canWrite && <button className="btn" onClick={() => setCreate({})}>+ New AMC</button>}</div>
      <FreeServiceMissing />
      <Card pad={false}>
        <DataTable
          csvName="amc-contracts" rows={rows} onRow={(r) => go('service/amc/' + r.id)} initialSort={{ key: 'end' }}
          columns={[
            { mobile: 'sub', key: 'number', label: 'AMC' },
            { mobile: 'title', key: 'clientName', label: 'Client', render: (r) => <>{r.clientName} <ClientNo projectId={r.projectId} clientId={r.clientId} /><div className="muted small">{r.siteAddress}</div></>, csv: (r) => r.clientName },
            { key: 'type', label: 'Type' },
            { mobile: 'hide', key: 'lifts', label: 'Lifts', align: 'r' },
            { key: 'end', label: 'Period', value: (r) => `${fmtDate(r.start)} → ${fmtDate(r.end)}`, sortValue: (r) => r.end, csv: (r) => r.start + ' to ' + r.end },
            { key: 'value', label: 'Value / yr', align: 'r', render: (r) => (r.free ? <Badge tone="green">Free</Badge> : inr(r.value)), sortValue: (r) => Number(r.value), csv: (r) => (r.free ? 'Free' : r.value) },
            { key: 'status', label: 'Status', render: (r) => <Badge>{amcState(r)}</Badge>, csv: amcState },
          ]}
        />
      </Card>
      {(create || (newFromProject && fromProject)) && <AmcForm initial={fromProject && newFromProject ? { clientId: fromProject.clientId, projectId: fromProject.id, siteAddress: fromProject.siteAddress, lifts: fromProject.lifts, start: addMonths(fromProject.handover?.date || today(), 12) } : create} onClose={() => { setCreate(null); if (newFromProject) go('service/amc'); }} />}
      {open && <AmcView key={open.id} a={open} canWrite={canWrite} onClose={() => go('service/amc')} />}
    </>
  );
}

function AmcForm({ initial = {}, onClose }) {
  const clients = useCol('clients');
  const start = initial.start || today();
  const { f, setF, bind } = useForm({ type: 'Comprehensive', lifts: 1, visitsPerYear: 12, value: '', start, end: addDays(addMonths(start, 12), -1), status: 'Active', ...initial });
  const cLifts = useCol('lifts', [['clientId', '==', f.clientId || '_']], !!f.clientId);
  const toggleLift = (l) => setF((p) => {
    const ids = new Set(p.liftIds || []);
    ids.has(l.id) ? ids.delete(l.id) : ids.add(l.id);
    const pick = cLifts.filter((x) => ids.has(x.id));
    return { ...p, liftIds: [...ids], liftCodes: pick.map((x) => x.code), lifts: pick.length || p.lifts };
  });
  const save = async () => {
    if (!f.clientId || !f.start || !f.end) return act(async () => { throw new Error('Client and period are required'); });
    const c = clients.find((x) => x.id === f.clientId);
    const { id, createdAt, createdBy, createdByName, updatedAt, updatedBy, ...data } = f;
    data.clientName = c?.name;
    data.siteAddress ||= c?.address || '';
    if (id) { await act(() => updateDoc('amcs', id, data, data.number), 'AMC updated'); onClose(); return; }
    data.number = await nextNumber('AMC');
    const nid = await act(() => addDoc('amcs', data, data.number), 'AMC created');
    if (data.renewedFrom) await updateDoc('amcs', data.renewedFrom, { status: 'Renewed' });
    await postActivity({ clientId: data.clientId, projectId: data.projectId || null, text: `AMC ${data.number} (${data.type}) active from ${fmtDate(data.start)} to ${fmtDate(data.end)}.`, visibleToClient: true, kind: 'service' });
    onClose();
    go('service/amc/' + nid);
  };
  return (
    <Modal title={f.id ? 'Edit AMC' : 'New AMC contract'} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Save</button></>}>
      <div className="form-grid">
        <Field label="Client *" span={2}><Select options={clients.map((c) => ({ value: c.id, label: c.name }))} {...bind('clientId')} /></Field>
        <Field label="Site address" span={2}><input {...bind('siteAddress')} /></Field>
        <Field label="Type"><Select options={AMC_TYPES} placeholder={false} {...bind('type')} /></Field>
        {cLifts.length > 0 ? <Field label="Lifts covered" span={2} hint="From the lift register — each lift's history then shows this AMC">
          <div className="chips">{cLifts.map((l) => <label key={l.id} className={'chip' + ((f.liftIds || []).includes(l.id) ? ' on' : '')}><input type="checkbox" hidden checked={(f.liftIds || []).includes(l.id)} onChange={() => toggleLift(l)} />{l.code}{l.name ? ' · ' + l.name : ''}</label>)}</div>
        </Field> : null}
        <Field label="No. of lifts"><input type="number" {...bind('lifts', 'number')} /></Field>
        <Field label="Start"><input type="date" value={f.start} onChange={(e) => setF((p) => ({ ...p, start: e.target.value, end: addDays(addMonths(e.target.value, 12), -1) }))} /></Field>
        <Field label="End"><input type="date" {...bind('end')} /></Field>
        <Field label="Contract value / year (₹, incl. GST)"><input type="number" {...bind('value', 'number')} /></Field>
        <Field label="Preventive visits / year"><input type="number" {...bind('visitsPerYear', 'number')} /></Field>
        <Field label="Billing" hint="Invoices for each period show up under “AMC bills due”"><Select options={Object.keys(AMC_BILLING)} placeholder={false} value={f.billing || 'Yearly'} onChange={(e) => setF((p) => ({ ...p, billing: e.target.value }))} /></Field>
        <Field label="Status"><Select options={['Active', 'Cancelled', 'Renewed']} placeholder={false} {...bind('status')} /></Field>
        <Field label="Scope / notes" span={2}><textarea rows={2} {...bind('notes')} /></Field>
      </div>
    </Modal>
  );
}

/* Preventive visits as repeating tickets: one per lift, every 12/visits-per-year months, until the AMC ends */
// lifts handed over before free service was tracked: start it with one tap
function FreeServiceMissing() {
  const done = useCol('projects', [['status', '==', 'Completed']]);
  const [open, setOpen] = useState(null);
  const list = done.filter((p) => p.handoverAt && !p.freeServiceAmcId && !p.noFreeService)
    .map((p) => { const from = p.handover?.date || new Date(p.handoverAt).toISOString().slice(0, 10); return { p, from, end: addDays(addMonths(from, freeMonthsOf(p)), -1) }; })
    .filter((r) => r.end >= today()).sort((a, b) => a.end.localeCompare(b.end));
  if (!list.length) return null;
  return (
    <Card title={<>Handed over — free service not in AMC yet <Badge tone="amber">{list.length}</Badge></>}>
      <p className="muted small">These lifts are still in their free maintenance period. Start it so they show here with their end date and the AMC offer near the end.</p>
      {list.map(({ p, from, end }) => <div key={p.id} className="row between wrap mo-bill">
        <span><b>{p.clientName}</b> <span className="muted small">handed over {fmtDate(from)} · free until {fmtDate(end)}</span></span>
        <span className="row gap"><button className="btn sm" onClick={() => setOpen(p)}>Start free service</button><button className="btn ghost sm" onClick={() => act(() => updateDoc('projects', p.id, { noFreeService: true }, p.code), 'Hidden')}>No free service</button></span>
      </div>)}
      {open && <StartFreeService p={open} onClose={() => setOpen(null)} />}
    </Card>
  );
}

/* Free maintenance after handover (months agreed on the quotation): an AMC of type "Free service", value 0,
   from the handover date — so the lift shows in Service & AMC with its end date, visits and the renewal offer near the end. */
export async function startFreeService(p, date, months) {
  months = Number(months) || 0;
  if (!months || !date) return null;
  const lifts = await queryOnce('lifts', [['projectId', '==', p.id]]).catch(() => []);
  const hp = p.handoverPack || {};
  const x = p.proposal || p.quote?.proposal || {};
  const data = {
    type: 'Free service', free: true, value: 0, billing: 'Yearly', status: 'Active',
    clientId: p.clientId, clientName: p.clientName, projectId: p.id, siteAddress: addrLine(p.siteAddress, p.siteCity) || p.siteAddress || '',
    lifts: lifts.length || num(p.lifts) || 1, liftIds: lifts.map((l) => l.id), liftCodes: lifts.map((l) => l.code),
    visitsPerYear: 12, start: date, end: addDays(addMonths(date, months), -1), freeMonths: months, contactPhone: p.contactPhone || '',
    // the paid AMC price agreed on the quotation / handover pack, offered when the free period ends
    afterFree: { amcWithout: num(hp.amcWithout || x.amcWithout), amcComp: num(hp.amcComp || x.amcComp) },
  };
  data.number = await nextNumber('AMC');
  const id = await addDoc('amcs', data, data.number);
  await updateDoc('projects', p.id, { freeServiceAmcId: id, freeMonths: months }, p.code);
  await postActivity({ projectId: p.id, clientId: p.clientId, text: `Free maintenance for ${months} months — from ${fmtDate(date)} to ${fmtDate(data.end)} (${data.number}).`, visibleToClient: true, kind: 'service' });
  return id;
}

export function StartFreeService({ p, onClose }) {
  const [date, setDate] = useState(p.handover?.date || today());
  const [months, setMonths] = useState(freeMonthsOf(p));
  return (
    <Modal title="Start free service" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={() => act(async () => { if (!(Number(months) > 0)) throw new Error('Enter the free months'); await startFreeService(p, date, months); onClose(); }, 'Free service added to Service & AMC')}>Start</button></>}>
      <div className="form-grid">
        <Field label="From (handover date)"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Free months" hint="As agreed on the quotation"><input type="number" min="1" value={months} onChange={(e) => setMonths(e.target.value)} /></Field>
      </div>
      {Number(months) > 0 && date && <p className="small">Free service until <b>{fmtDate(addDays(addMonths(date, Number(months)), -1))}</b>. It shows in Service & AMC; the renewal offer comes up near the end.</p>}
    </Modal>
  );
}

export async function makeAmcVisitTickets(a, staff, firstDate, user, liftsList) {
  const per = Math.max(1, Math.round(12 / (Number(a.visitsPerYear) || 12)));
  const lifts = liftsList.length ? liftsList : [{ id: null, code: '', name: '' }];
  const company = (await getOne('settings', 'company')) || {};
  const ty = ticketTypesOf({ ...company, ticketTypes: company.ticketTypes || undefined }).find((z) => z.name === 'Service visit');
  for (const l of lifts) {
    await addDoc('taskRepeats', {
      type: 'Service visit', title: `AMC visit${l.code ? ' ' + l.code : ''} — ${a.clientName}`, notes: `AMC ${a.number} (${a.type}). Preventive maintenance${l.name ? ' of ' + l.name : ''}.`,
      clientId: a.clientId, clientName: a.clientName, address: a.siteAddress || '', phone: a.contactPhone || '', amcId: a.id, liftId: l.id, projectId: a.projectId || null,
      assigneeStaffId: staff.id, assigneeName: staff.name, priority: 'Normal', checklist: (ty?.steps || []).map((t2) => ({ t: t2, done: false })), needPhoto: !!ty?.photo, needSign: !!ty?.sign,
      every: 'months', months: per, startDate: firstDate, lastDate: addDays(firstDate, -1), endDate: a.end, active: true, byUid: user?.id || '', byName: user?.name || '',
    }, `AMC visits ${a.number}`);
  }
  return lifts.length;
}
function AmcVisitTickets({ a, client, existing, onClose }) {
  const staff = useCol('staff').filter((x) => x.active !== false);
  const lifts = useCol('lifts', [['clientId', '==', a.clientId]]);
  const covered = a.liftIds?.length ? lifts.filter((l) => a.liftIds.includes(l.id)) : lifts;
  const first = a.start > today() ? a.start : today();
  const [sid, setSid] = useState('');
  const [date, setDate] = useState(addDays(first, 7));
  const per = Math.max(1, Math.round(12 / (Number(a.visitsPerYear) || 12)));
  const save = () => act(async () => {
    const s = staff.find((x) => x.id === sid);
    if (!s) throw new Error('Choose who does the visits');
    if (existing.some((r) => r.active !== false)) throw new Error('Visit tickets are already set up — stop them first to change');
    await makeAmcVisitTickets({ ...a, contactPhone: client.phone || '' }, s, date, me(), covered);
  }, 'Visit tickets set up — a ticket is made on each visit date').then(onClose);
  return (
    <Modal title={'Visit tickets — ' + a.number} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Set up</button></>}>
      <p className="muted small">A “Service visit” ticket (with its checklist, photo and client signature) is made {per === 1 ? 'every month' : `every ${per} months`} for {covered.length ? `each of the ${covered.length} lift(s): ${covered.map((l) => l.code).join(', ')}` : 'this AMC'}, until {fmtDate(a.end)}. Use this instead of “Generate PM schedule” if your service team works from tickets.</p>
      <div className="form-grid">
        <Field label="Who does the visits *"><Select options={staff.map((x) => ({ value: x.id, label: x.name + (x.designation ? ' · ' + x.designation : '') }))} value={sid} onChange={(e) => setSid(e.target.value)} /></Field>
        <Field label="First visit on"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function AmcView({ a, canWrite, onClose }) {
  const teams = useCol('teams');
  const visits = useCol('visits', [['amcId', '==', a.id]]);
  const complaints = useCol('complaints', [['amcId', '==', a.id]]);
  const client = useDoc('clients', a.clientId) || {};
  const [modal, setModal] = useState(null);
  const reps = useCol('taskRepeats', [['amcId', '==', a.id]]);
  const stopReps = () => act(async () => { for (const r of reps) await updateDoc('taskRepeats', r.id, { active: false }, r.title); }, 'Visit tickets stopped');
  const [team, setTeam] = useState('');
  const [msg, setMsg] = useState('');
  const done = visits.filter((v) => v.status === 'Done').length;

  const generate = async () => {
    if (!team) return setMsg('Pick a team');
    const n = Number(a.visitsPerYear) || 12;
    const gap = 12 / n;
    const existing = new Set(visits.map((v) => v.date));
    const t = teams.find((x) => x.id === team);
    let created = 0;
    await act(async () => {
      for (let i = 0; i < n; i++) {
        const d = addDays(addMonths(a.start, Math.round(i * gap)), 7);
        if (d < today() || d > a.end || existing.has(d)) continue;
        await addDoc('visits', { type: 'AMC Preventive Visit', clientId: a.clientId, clientName: a.clientName, siteAddress: a.siteAddress, contactPhone: client.phone || '', amcId: a.id, projectId: null, teamId: team, teamName: t?.name || '', date: d, status: 'Scheduled', title: `PM visit ${i + 1}/${n} – ${a.clientName}` }, 'PM schedule');
        created++;
      }
    }, 'Maintenance schedule created');
    if (!created) setMsg('No new visits — all remaining dates are already scheduled.'); else setModal(null);
  };

  return (
    <>
      <Modal title={`${a.number} · ${a.clientName}`} onClose={onClose}
        footer={<>
          <span className="spacer" />
          {canWrite && <button className="btn ghost" onClick={() => setModal('edit')}>Edit</button>}
          {canWrite && <button className="btn ghost" onClick={() => setModal('plan')}>Generate PM schedule</button>}
          {canWrite && <button className="btn ghost" onClick={() => setModal('tickets')}>Visit tickets</button>}
          {canWrite && <button className="btn ghost" onClick={() => setModal('bill')}>Bill AMC</button>}
          {canWrite && <button className="btn" onClick={() => setModal('renew')}>Renew</button>}
        </>}>
        <dl className="dl">
          <dt>Status</dt><dd><Badge>{amcState(a)}</Badge> {daysUntil(a.end) >= 0 ? `${daysUntil(a.end)} days left` : `expired ${-daysUntil(a.end)} days ago`}</dd>
          <dt>Type</dt><dd>{a.type} · {a.lifts} lift(s){a.liftCodes?.length ? <> · {a.liftIds.map((id, i) => <a key={id} href={'#/service/lifts/' + id}> {a.liftCodes[i]}</a>)}</> : null}</dd>
          <dt>Visit tickets</dt><dd>{reps.filter((r) => r.active !== false).length ? <>{reps.filter((r) => r.active !== false).length} repeating ticket(s) · {repeatLabel(reps[0])} · for <b>{reps[0].assigneeName}</b>{canWrite && <> · <button className="link" onClick={stopReps}>Stop</button></>}</> : <span className="muted">Not set up</span>}</dd>
          <dt>Period</dt><dd>{fmtDate(a.start)} → {fmtDate(a.end)}</dd>
          <dt>Value</dt><dd>{inr(a.value)} / year · billed {(a.billing || 'Yearly').toLowerCase()}</dd>
          <dt>Site</dt><dd>{a.siteAddress}</dd>
          <dt>Visits</dt><dd>{done} done of {a.visitsPerYear} planned · {visits.filter((v) => v.status === 'Scheduled').length} scheduled</dd>
          <dt>Complaints</dt><dd>{complaints.length} under this contract</dd>
          {a.notes && <><dt>Scope</dt><dd>{a.notes}</dd></>}
        </dl>
        {client.phone && daysUntil(a.end) <= 30 && <a className="btn ghost sm" target="_blank" rel="noreferrer" href={waLink(client.phone, `Dear ${client.contactPerson || client.name}, your lift AMC ${a.number} ${daysUntil(a.end) < 0 ? 'expired on' : 'expires on'} ${fmtDate(a.end)}. Please renew to continue uninterrupted maintenance & breakdown support. — DeeCee Elevators`)}>Send renewal reminder on WhatsApp</a>}
        <h4 className="section-title">Visit history</h4>
        {visits.length === 0 ? <Empty>No visits yet</Empty> : <ul className="list">{[...visits].sort((x, y) => (x.date < y.date ? 1 : -1)).map((v) => <li key={v.id} className="clickable" onClick={() => go('service/visits/' + v.id)}><span>{fmtDate(v.date)} · {v.type} · {v.teamName}</span><Badge>{v.status}</Badge></li>)}</ul>}
      </Modal>
      {modal === 'edit' && <AmcForm initial={a} onClose={() => setModal(null)} />}
      {modal === 'tickets' && <AmcVisitTickets a={a} client={client} existing={reps} onClose={() => setModal(null)} />}
      {modal === 'renew' && <AmcForm initial={{ clientId: a.clientId, projectId: a.projectId || null, siteAddress: a.siteAddress, lifts: a.lifts, liftIds: a.liftIds || [], liftCodes: a.liftCodes || [], type: a.type, value: a.value, visitsPerYear: a.visitsPerYear, start: addDays(a.end, 1), renewedFrom: a.id }} onClose={() => setModal(null)} />}
      {modal === 'bill' && <InvoiceForm initial={{ clientId: a.clientId, amcId: a.id, projectId: a.projectId || '', items: [{ desc: `Annual Maintenance Contract (${a.type}) – ${a.lifts} lift(s), ${fmtDate(a.start)} to ${fmtDate(a.end)}`, hsn: '', qty: 1, rate: Math.round((Number(a.value) / 1.18) * 100) / 100 }] }} onClose={() => setModal(null)} onSaved={(id) => go('billing/invoices/' + id)} />}
      {modal === 'plan' && (
        <Modal title="Generate preventive maintenance schedule" onClose={() => setModal(null)} footer={<><button className="btn ghost" onClick={() => setModal(null)}>Cancel</button><button className="btn" onClick={generate}>Create visits</button></>}>
          <p className="muted">Creates {a.visitsPerYear} evenly spaced visits across the contract period (skipping past dates and dates already scheduled). They appear on the team's phones.</p>
          <Field label="Service team"><Select options={teamOptions(teams, 'Service')} value={team} onChange={(e) => setTeam(e.target.value)} /></Field>
          {msg && <div className="form-msg">{msg}</div>}
        </Modal>
      )}
    </>
  );
}

/* ---------------- FIELD JOBS ---------------- */
function Visits({ openId, user }) {
  const teams = useCol('teams');
  const [filter, setFilter] = useState('Upcoming');
  const [teamF, setTeamF] = useState('');
  const t = today();
  const filters = filter === 'Today' ? [['date', '==', t]] : filter === 'Done' ? [['date', '>=', addDays(t, -90)]] : [['status', 'in', ['Scheduled', 'In Progress']]];
  const rows = useCol('visits', filters, true, { office: true });
  const [create, setCreate] = useState(false);
  const shown = rows.filter((v) => (filter === 'Upcoming' ? v.date >= t : filter === 'Overdue' ? v.date < t : filter === 'Done' ? v.status === 'Done' : true)).filter((v) => !teamF || v.teamId === teamF);
  return (
    <>
      <div className="chips">
        {['Today', 'Upcoming', 'Overdue', 'Done'].map((s) => <button key={s} className={'chip' + (filter === s ? ' on' : '')} onClick={() => setFilter(s)}>{s === 'Done' ? 'Done (90 days)' : s}</button>)}
        <Select className="chip-select" options={teams.map((x) => ({ value: x.id, label: x.name }))} placeholder="All teams" value={teamF} onChange={(e) => setTeamF(e.target.value)} />
        <span className="spacer" />
        <button className="btn" onClick={() => setCreate(true)}>+ Schedule job</button>
      </div>
      <Card pad={false}>
        <DataTable
          csvName="field-jobs" rows={shown} onRow={(r) => go('service/visits/' + r.id)} initialSort={{ key: 'date', desc: filter === 'Done' }}
          columns={[
            { mobile: 'sub', key: 'date', label: 'Date', render: (r) => <span className={r.status !== 'Done' && r.date < t ? 'danger-text' : ''}>{fmtDate(r.date)}</span>, sortValue: (r) => r.date, csv: (r) => r.date },
            { mobile: 'title', key: 'title', label: 'Job', render: (r) => <><b>{r.title}</b><div className="muted small">{r.type}</div></>, csv: (r) => r.title },
            { key: 'clientName', label: 'Client' },
            { key: 'teamName', label: 'Team', value: (r) => r.teamName || '—' },
            { key: 'status', label: 'Status', render: (r) => <Badge>{r.status}</Badge>, csv: (r) => r.status },
          ]}
        />
      </Card>
      {create && <VisitForm onClose={() => setCreate(false)} />}
      {openId && <VisitReport id={openId} user={user} onClose={() => go('service/visits')} />}
    </>
  );
}

export function VisitReport({ id, user, onClose }) {
  const v = useDoc('visits', id);
  const [edit, setEdit] = useState(false);
  const [del, setDel] = useState(false);
  if (!v) return null;
  const checks = Object.keys(v.checklist || {}).length;
  return (
    <>
      <Modal title={v.title} onClose={onClose}
        footer={<>
          {hasAny(user, 'service', 'projects') && (del ? <button className="btn danger-btn" onClick={() => act(() => deleteDoc('visits', v.id, v.title), 'Deleted').then(onClose)}>Confirm delete</button> : <button className="btn ghost danger" onClick={() => setDel(true)}>Delete</button>)}
          <span className="spacer" />
          {v.status !== 'Done' && <button className="btn ghost" onClick={() => setEdit(true)}>Edit / reassign</button>}
          {v.status !== 'Done' && <button className="btn" onClick={() => go('tech/' + v.id)}>Open in Field App</button>}
        </>}>
        <dl className="dl">
          <dt>Status</dt><dd><Badge>{v.status}</Badge> {v.doneAt && fmtDateTime(v.doneAt)}{v.doneBy ? ' · ' + v.doneBy : ''}</dd>
          <dt>Type</dt><dd>{v.type}</dd>
          <dt>Client</dt><dd><a href={'#/clients/' + v.clientId}>{v.clientName}</a></dd>
          {v.projectId && <><dt>Order</dt><dd><a href={'#/orders/' + v.projectId}>Open client tab</a></dd></>}
          <dt>Date</dt><dd>{fmtDate(v.date)}</dd>
          <dt>Team</dt><dd>{v.teamName || '—'}</dd>
          {(v.startLoc || v.doneLoc) && <><dt>Location</dt><dd>{v.startLoc && <a href={`https://www.google.com/maps?q=${v.startLoc.lat},${v.startLoc.lng}`} target="_blank" rel="noreferrer"><Icon k="pin" size={13} /> started here</a>}{v.startLoc && v.doneLoc && ' · '}{v.doneLoc && <a href={`https://www.google.com/maps?q=${v.doneLoc.lat},${v.doneLoc.lng}`} target="_blank" rel="noreferrer"><Icon k="pin" size={13} /> completed here</a>}</dd></>}
          <dt>Site</dt><dd>{v.siteAddress || '—'}</dd>
          {v.instructions && <><dt>Instructions</dt><dd>{v.instructions}</dd></>}
          {v.notes && <><dt>Work done</dt><dd className="pre">{v.notes}</dd></>}
          {v.partsUsed && <><dt>Parts used</dt><dd>{v.partsUsed}</dd></>}
          {v.customerName && <><dt>Signed by</dt><dd>{v.customerName}</dd></>}
        </dl>
        {checks > 0 && <><h4 className="section-title">Checklist</h4><ul className="checklist">{AMC_CHECKLIST.map((c) => <li key={c} className={v.checklist?.[c] ? 'ok' : ''}>{v.checklist?.[c] ? '✓' : '○'} {c}</li>)}</ul></>}
        <PhotoGrid refId={v.id} />
        {v.signature && <><h4 className="section-title">Customer signature</h4><img className="sig-img" src={v.signature} alt="Customer signature" /></>}
      </Modal>
      {edit && <VisitForm initial={v} onClose={() => setEdit(false)} />}
    </>
  );
}
