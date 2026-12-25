// Calendar: My day (one person, time order), People (week, drag to plan), Teams (week) — and the daily site diary.
import { sent, installPct, matOf } from '../installPlan';
import { pref, savePrefs } from '../prefs';
import { nextStep } from './SiteWork';
import React, { useMemo, useState } from 'react';
import { Icon } from '../icons';
import { useCol, useDoc, PageHeader, Card, Badge, Modal, Field, Select, act, go, Empty, Tabs, Note, useSettings, WaIcon } from '../ui';
import { setDoc, updateDoc, postActivity, me, setQuiet, addQuiet, deleteQuiet } from '../data';
import { today, addDays, fmtDate, num, inr, waLink, mapsLink } from '../utils';
import { VisitForm } from './shared';
import { hasAny, isAdminU } from '../roles';
import { reportsUnder } from '../org';
import { TaskForm, TicketView, dayListText, routeUrl } from './Team';
import { t } from '../i18n';

export const DELAYS = ['No delay', 'Material short / not arrived', 'Site not ready (civil work)', 'No power at site', 'Client asked to stop', 'Payment pending', 'Rain / weather', 'Team short-handed', 'Other'];
const mondayOf = (d) => { const x = new Date(d); const k = (x.getDay() + 6) % 7; x.setDate(x.getDate() - k); return x.toISOString().slice(0, 10); };
const dayName = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

export default function Calendar({ user, params }) {
  const staffAll = useCol('staff');
  const myTeam = reportsUnder(user.staffId, staffAll);
  const planner = isAdminU(user) || hasAny(user, 'projects', 'service') || myTeam.size > 0;
  const [mode, setMode] = useState(params?.[0] === 'month' || (['people', 'teams'].includes(params?.[0]) && planner) ? params[0] : 'me');
  const [week, setWeek] = useState(mondayOf(today()));
  return (
    <div className="page">
      <PageHeader title="Calendar" sub={mode === 'month' ? 'The whole month: jobs, tickets, follow-ups, payments, handovers, dispatches, AMC renewals, leave and holidays' : mode === 'me' ? 'Your day: tickets, field jobs, follow-ups, payments due and leave — in time order' : mode === 'people' ? 'Who is doing what this week — drag a ticket to another day or person' : 'Which team is where this week — installation sites, surveys, service and AMC visits'}
        actions={<div className="row gap wrap">
          <Tabs value={mode} onChange={setMode} tabs={[{ key: 'me', label: 'My day' }, { key: 'month', label: 'Month' }, ...(planner ? [{ key: 'people', label: 'People' }, { key: 'teams', label: 'Teams' }] : [])]} />
          {(mode === 'people' || mode === 'teams') && <><button className="btn ghost" onClick={() => setWeek(addDays(week, -7))} aria-label="Previous week">‹</button><button className="btn ghost" onClick={() => setWeek(mondayOf(today()))}>This week</button><button className="btn ghost" onClick={() => setWeek(addDays(week, 7))} aria-label="Next week">›</button></>}
        </div>} />
      {mode === 'me' && <MyDayCal user={user} staffAll={staffAll} myTeam={myTeam} planner={planner} />}
      {mode === 'month' && <MonthCal user={user} staffAll={staffAll} myTeam={myTeam} planner={planner} />}
      {mode === 'people' && <PeopleWeek user={user} week={week} staffAll={staffAll} myTeam={myTeam} />}
      {mode === 'teams' && <TeamsWeek user={user} week={week} setWeek={setWeek} />}
    </div>
  );
}

/* ---------- what a person has on each day ---------- */
const ACTIVE = ['Open', 'In progress'];
const toMin = (t2) => { const m = /^(\d{1,2}):(\d{2})/.exec(t2 || ''); return m ? +m[1] * 60 + +m[2] : null; };
const KIND = { ticket: 'Ticket', job: 'Field job', follow: 'Follow-up', pay: 'Payment due', leave: 'Leave', holiday: 'Holiday', own: 'My diary', handover: 'Target handover', dispatch: 'Material needed', renew: 'AMC renewal', diary: 'Site diary' };
// what can be switched on and off — each person's choice is remembered on their login
const FILTERS = { ticket: 'Tickets', job: 'Site jobs', follow: 'Follow-ups', pay: 'Payments', company: 'Handover & dispatch', renew: 'AMC renewals', leave: 'Leave', own: 'My diary' };
const groupOf = (k) => (k === 'handover' || k === 'dispatch' ? 'company' : k === 'diary' ? 'job' : k);
function useCalFilter() {
  const [off, setOff] = useState(() => pref('calOff', []));
  const toggle = (k) => { const n = off.includes(k) ? off.filter((x) => x !== k) : [...off, k]; setOff(n); savePrefs({ calOff: n }).catch(() => {}); };
  return { off, toggle, show: (x) => !off.includes(groupOf(x.kind || x)) };
}
function FilterChips({ f, kinds }) {
  const list = Object.keys(FILTERS).filter((k) => kinds.includes(k));
  if (list.length < 2) return null;
  return (
    <div className="cal-filters" role="group" aria-label="Show on the calendar">
      {list.map((k) => <button key={k} type="button" className={'cal-filter f-' + k + (f.off.includes(k) ? '' : ' on')} aria-pressed={!f.off.includes(k)} onClick={() => f.toggle(k)}><i aria-hidden="true" />{FILTERS[k]}</button>)}
    </div>
  );
}
// company dates: target handovers, material needed on site, AMC contracts ending — for the teams that act on them
function useCompanyDates(from, to, user) {
  const admin = isAdminU(user);
  const seeHand = admin || hasAny(user, 'projects', 'sales');
  const seeDisp = admin || hasAny(user, 'projects', 'stores');
  const seeRenew = admin || hasAny(user, 'service', 'accounts');
  const sites = useCol('projects', [['status', '==', 'Order']], seeHand || seeDisp);
  const amcs = useCol('amcs', [['end', '>=', from], ['end', '<=', to]], seeRenew);
  return useMemo(() => {
    const out = [];
    if (seeHand || seeDisp) sites.forEach((p) => {
      if (seeHand && !p.handoverAt && p.expectedHandover >= from && p.expectedHandover <= to) out.push({ k: 'h' + p.id, kind: 'handover', date: p.expectedHandover, time: '', title: 'Target handover', client: p.clientName, address: p.siteAddress, phone: p.contactPhone, teamId: p.teamId || null, staffIds: [], late: p.expectedHandover < today(), raw: p, go: 'orders/' + p.id });
      if (seeDisp) [1, 2].forEach((ph) => { const m = matOf(p, ph); if (m.requested && m.neededBy >= from && m.neededBy <= to && !sent(p, ph)) out.push({ k: 'd' + ph + p.id, kind: 'dispatch', date: m.neededBy, time: '', title: `Dispatch ${ph} needed at site`, client: p.clientName, address: p.siteAddress, teamId: p.teamId || null, staffIds: [], late: m.neededBy < today(), raw: p, go: 'orders/' + p.id }); });
    });
    if (seeRenew) amcs.filter((a) => a.status === 'Active' && !a.renewal?.lost).forEach((a) => out.push({ k: 'r' + a.id, kind: 'renew', date: a.end, time: '', title: `AMC ends${a.number ? ' · ' + a.number : ''}${a.free ? ' (free service)' : ''}`, client: a.clientName, phone: a.contactPhone, staffIds: [], raw: a, go: 'service/amc/' + a.id }));
    return out;
  }, [sites, amcs, from, to]); // eslint-disable-line react-hooks/exhaustive-deps
}

const OWN_TYPES = ['To-do', 'Meeting', 'Call', 'Site visit', 'Reminder'];
export const holidaysOf = (company) => Object.fromEntries(String(company.holidays || '').split('\n').map((l) => /^(\d{4}-\d{2}-\d{2})\s*(.*)$/.exec(l.trim())).filter(Boolean).map((m) => [m[1], m[2] || 'Holiday']));
export const dayLimitOf = (company) => Number(company.dayLimit) || 4;

function usePlan(from, to, opts = {}) {
  const company = useSettings();
  const { sales, accounts } = opts;
  const staff = useCol('staff');
  const tks = useCol('tasks', [['due', '>=', from], ['due', '<=', to]]);
  const openT = useCol('tasks', [['status', 'in', ACTIVE]]);
  const visits = useCol('visits', [['date', '>=', from], ['date', '<=', to]], opts.visits !== false);
  const follows = useCol('projects', [['enquiry.followUpDate', '>=', from], ['enquiry.followUpDate', '<=', to]], !!sales);
  const invs = useCol('invoices', [['dueDate', '>=', from], ['dueDate', '<=', to]], !!accounts);
  const leaves = useCol('leaves', [['status', '==', 'Approved'], ['to', '>=', from]]);
  const hol = holidaysOf(company);
  const limit = dayLimitOf(company);
  return useMemo(() => {
    const teamOf = (id) => staff.find((x) => x.id === id)?.teamId || null;
    const items = [];
    tks.filter((x) => !x.cancelled).forEach((x) => items.push({ k: 't' + x.id, kind: 'ticket', date: x.due, time: x.time || '', hours: num(x.hours) || 0, title: x.title, client: x.clientName, address: x.address, phone: x.phone, staffIds: [x.assigneeStaffId], who: x.assigneeName, done: ['Done', 'Closed'].includes(x.status), late: ACTIVE.includes(x.status || 'Open') && x.due < today(), urgent: x.priority === 'High', no: x.number, raw: x, go: 'tasks/all/' + x.id }));
    visits.forEach((v) => {
      const ids = v.technicianId ? [v.technicianId] : staff.filter((x) => x.teamId && x.teamId === v.teamId).map((x) => x.id);
      items.push({ k: 'v' + v.id, kind: 'job', date: v.date, time: v.time || '', hours: num(v.hours) || 0, title: (v.title && v.title !== v.type ? v.title + ' · ' : '') + v.type.replace(' / Complaint', ''), client: v.clientName, address: v.siteAddress, phone: v.contactPhone, staffIds: ids, who: v.teamName, done: v.status === 'Done', raw: v, go: 'service/visits/' + v.id });
    });
    follows.filter((p) => p.status === 'Enquiry').forEach((p) => items.push({ k: 'f' + p.id, kind: 'follow', date: p.enquiry.followUpDate, time: '', title: 'Follow up: ' + (p.title || 'quotation'), client: p.clientName, phone: p.contactPhone, address: '', staffIds: p.salesBy ? [p.salesBy] : [], who: p.salesName, raw: p, go: 'enquiries/' + p.id }));
    invs.filter((i) => i.status === 'Active' && num(i.total) - num(i.paid) >= 1).forEach((i) => items.push({ k: 'i' + i.id, kind: 'pay', date: i.dueDate, time: '', title: `Payment due ${inr(num(i.total) - num(i.paid))} · ${i.number}`, client: i.clientName, phone: i.phone, staffIds: ['__accounts'], raw: i, go: 'billing/invoices/' + i.id }));
    const onLeave = (sid, d) => leaves.find((l) => l.staffId === sid && l.from <= d && l.to >= d);
    const unplanned = openT.filter((x) => !x.cancelled && (!x.due || x.due < today()));
    // same person, same day, times that overlap → mark both
    const clash = (list) => {
      const timed = list.filter((x) => toMin(x.time) !== null && !x.done).sort((a, b) => toMin(a.time) - toMin(b.time));
      for (let i = 1; i < timed.length; i++) {
        const prev = timed[i - 1]; const end = toMin(prev.time) + Math.round((prev.hours || 1) * 60);
        if (toMin(timed[i].time) < end) { prev.clash = true; timed[i].clash = true; }
      }
      return list;
    };
    const sortDay = (list) => [...list].sort((a, b) => (toMin(a.time) ?? 9999) - (toMin(b.time) ?? 9999) || (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0));
    const forPerson = (sid, d) => clash(sortDay(items.filter((x) => x.date === d && x.staffIds.includes(sid)).map((x) => ({ ...x }))));
    const load = (list) => list.filter((x) => ['ticket', 'job'].includes(x.kind) && !x.done).length;
    return { items, staff, teamOf, onLeave, unplanned, forPerson, sortDay, clash, load, hol, limit, leaves };
  }, [tks, openT, visits, follows, invs, leaves, staff, company]);
}

/* .ics so a job lands in the phone's own calendar with a reminder */
const icsEsc = (x) => String(x || '').replace(/[\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
function icsFile(list, name) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ev = list.map((x) => {
    const d = x.date.replace(/-/g, '');
    const m = toMin(x.time);
    const start = m !== null ? `DTSTART:${d}T${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}00` : `DTSTART;VALUE=DATE:${d}`;
    const dur = m !== null ? `DURATION:PT${Math.max(15, Math.round((x.hours || 1) * 60))}M` : 'DURATION:P1D';
    return ['BEGIN:VEVENT', `UID:${x.k}@deecee`, `DTSTAMP:${stamp}`, start, dur, `SUMMARY:${icsEsc((x.no ? x.no + ' ' : '') + x.title + (x.client ? ' — ' + x.client : ''))}`, x.address ? `LOCATION:${icsEsc(x.address)}` : '', `DESCRIPTION:${icsEsc([x.phone ? 'Phone: ' + x.phone : '', location.origin + location.pathname + '#/' + x.go].filter(Boolean).join('\n'))}`,
      ...(m !== null ? ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', 'TRIGGER:-PT' + pref('remindMins', 30) + 'M', 'END:VALARM'] : []), 'END:VEVENT'].filter(Boolean).join('\r\n');
  });
  const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dee Cee Elevators//Company OS//EN', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
  a.download = (name || 'Dee Cee job') + '.ics'; document.body.appendChild(a); a.click(); a.remove();
}

/* ---------- My day: one person's day in time order (phone first) ---------- */
function MyDayCal({ user, staffAll, myTeam, planner }) {
  const admin = isAdminU(user);
  const people = staffAll.filter((x) => x.active !== false && (x.id === user.staffId || admin || myTeam.has(x.id))).sort((a, b) => (a.id === user.staffId ? -1 : b.id === user.staffId ? 1 : a.name.localeCompare(b.name)));
  const [sid, setSid] = useState(user.staffId || people[0]?.id || '');
  const [day, setDay] = useState(today());
  const [start, setStart] = useState(mondayOf(today()));
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const person = staffAll.find((x) => x.id === sid);
  const mine = sid === user.staffId;
  const plan = usePlan(days[0], days[6], { sales: mine ? hasAny(user, 'sales') : hasAny(user, 'sales') || admin, accounts: mine && hasAny(user, 'accounts') });
  const [open, setOpen] = useState(null);
  const [planT, setPlanT] = useState(null);
  const [form, setForm] = useState(null);
  // personal diary: my own entries (private), or the ones a team member shared with me
  // own diary: by staff record when linked (survives a change of login email), else by login
  const ownKey = user.staffId ? ['staffId', '==', user.staffId] : ['uid', '==', user.id];
  const ownRows = useCol('planner', [ownKey, ['date', '>=', days[0]], ['date', '<=', days[6]]], mine);
  const sharedRows = useCol('planner', [['staffId', '==', sid || '_'], ['shared', '==', true], ['date', '>=', days[0]], ['date', '<=', days[6]]], !mine && !!sid);
  const pending = useCol('planner', [ownKey, ['done', '==', false]], mine).filter((x) => x.date < today());
  const [ownForm, setOwnForm] = useState(null);
  const filt = useCalFilter();
  const comp = useCompanyDates(days[0], days[6], user);
  const ownItem = (x) => ({ k: 'o' + x.id, kind: 'own', date: x.date, time: x.time || '', hours: num(x.hours) || 0, title: x.title, typ: x.type, client: x.client, address: x.address, phone: x.phone, note: x.note, done: !!x.done, shared: !!x.shared, raw: x, go: 'calendar' });
  const own = (d) => (mine ? ownRows : sharedRows).filter((x) => x.date === d).map(ownItem);
  const extra = (d) => [...(mine && hasAny(user, 'accounts') ? plan.items.filter((x) => x.kind === 'pay' && x.date === d) : []), ...(mine ? comp.filter((x) => x.date === d) : []), ...own(d)];
  const all = sid ? plan.clash(plan.sortDay([...plan.forPerson(sid, day), ...extra(day)])) : [];
  const list = all.filter(filt.show);
  const kindsHere = [...new Set([...plan.items.filter((x) => x.staffIds.includes(sid)).map((x) => groupOf(x.kind)), ...(mine ? comp.map((x) => groupOf(x.kind)) : []), ...(mine && hasAny(user, 'accounts') ? ['pay'] : []), ...(mine ? ['own'] : [])])];
  const setOwn = (x, patch, msg) => act(() => setQuiet('planner', x.id, { ...patch, uid: user.id, updatedAt: Date.now() }), msg);
  const leave = sid && plan.onLeave(sid, day);
  const hol = plan.hol[day];
  const unplanned = plan.unplanned.filter((x) => x.assigneeStaffId === sid);
  const route = routeUrl(list.filter((x) => !x.done));
  const count = (d) => (sid ? [...plan.forPerson(sid, d).filter((x) => !x.done), ...extra(d)].filter(filt.show).length : 0);
  if (!sid) return <Card><Empty icon="calendar" title="Your login is not linked to a staff record">Ask the Admin to link your login to your name in Staff & Teams, so your tickets and jobs show here.</Empty></Card>;
  return (<>
    <div className="md-top">
      {people.length > 1 && <select className="md-person" aria-label="Whose day" value={sid} onChange={(e) => setSid(e.target.value)}>{people.map((x) => <option key={x.id} value={x.id}>{x.id === user.staffId ? 'Me — ' + x.name : x.name}</option>)}</select>}
      <div className="cal-days md-days">
        <button className="md-nav" onClick={() => { setStart(addDays(start, -7)); setDay(addDays(start, -7)); }} aria-label="Previous week">‹</button>
        {days.map((d) => <button key={d} className={(d === day ? 'on ' : '') + (d === today() ? 'today ' : '') + (plan.hol[d] ? 'hol' : '')} onClick={() => setDay(d)}><span>{new Date(d).toLocaleDateString('en-IN', { weekday: 'short' })}</span><b>{new Date(d).getDate()}</b>{count(d) > 0 && <i>{count(d)}</i>}</button>)}
        <button className="md-nav" onClick={() => { setStart(addDays(start, 7)); setDay(addDays(start, 7)); }} aria-label="Next week">›</button>
      </div>
    </div>
    <div className="md-head">
      <h3>{day === today() ? 'Today' : day === addDays(today(), 1) ? 'Tomorrow' : dayName(day)}{!mine && person ? ` — ${person.name}` : ''}</h3>
      <div className="row gap wrap">
        {route && <a className="btn ghost sm" href={route} target="_blank" rel="noreferrer"><Icon k="compass" size={14} /> Route for the day</a>}
        {list.length > 0 && <button className="btn ghost sm" onClick={() => icsFile(list.filter((x) => !x.done), `Dee Cee — ${dayName(day)}`)}><Icon k="calendar" size={14} /> Add day to phone calendar</button>}
        {!mine && person?.phone && list.some((x) => x.kind === 'ticket' && !x.done) && <a className="btn sm wa-btn" href={waLink(person.phone, dayListText(person.name, list.filter((x) => x.kind === 'ticket' && !x.done).map((x) => x.raw)))} target="_blank" rel="noreferrer"><WaIcon /> Send list</a>}
        {mine && <button className="btn ghost sm" onClick={() => setOwnForm({ date: day })}>+ My diary</button>}
        <button className="btn sm" onClick={() => setForm({ assigneeStaffId: sid, due: day })}>+ Ticket</button>
      </div>
    </div>
    <FilterChips f={filt} kinds={kindsHere} />
    {hol && <Note tone="amber"><b>Holiday:</b> {hol}</Note>}
    {leave && <Note tone="amber"><b>On leave</b> ({leave.type || 'Leave'}{leave.from !== leave.to ? `, ${fmtDate(leave.from)} – ${fmtDate(leave.to)}` : ''}){list.some((x) => !x.done) ? ' — but has work planned. Move it to someone else.' : ''}</Note>}
    {list.some((x) => x.clash) && <Note tone="red">Two jobs at the same time — change a time or give one to someone else.</Note>}
    {list.length === 0 ? <Card><Empty icon="calendar" title={all.length ? 'Nothing to show' : 'Nothing planned'}>{all.length ? `${all.length} item(s) hidden by the filters above. ` : ''}{unplanned.length ? 'Plan something from “Not planned” below.' : 'A free day.'}</Empty></Card> : (
      <ul className="md-list">{list.map((x) => (
        <li key={x.k} className={'md-item k-' + x.kind + (x.done ? ' done' : '') + (x.clash ? ' clash' : '') + (x.late ? ' late' : '')}>
          <div className="md-time">{x.time || '—'}{x.hours ? <span>{x.hours} h</span> : null}</div>
          <div className="grow" onClick={() => (x.kind === 'own' ? mine && setOwnForm(x.raw) : x.kind === 'ticket' ? setOpen(x.raw.id) : go(x.go))}>
            <div className="md-kind">{x.kind === 'own' ? (x.typ || 'My diary') + (x.shared ? ' · shared with manager' : mine ? ' · private' : '') : KIND[x.kind]}{x.no ? ' · ' + x.no : ''}{x.urgent ? ' · Urgent' : ''}{x.done ? ' · Done' : ''}{x.clash ? ' · Time clash' : ''}</div>
            <b>{x.kind === 'own' && mine && <input type="checkbox" className="md-check" checked={x.done} onClick={(e) => e.stopPropagation()} onChange={(e) => setOwn(x.raw, { done: e.target.checked, doneAt: e.target.checked ? Date.now() : null })} aria-label="Done" />}{x.title}</b>
            {(x.client || x.address) && <div className="small">{x.client}{x.address ? <span className="muted"> · {x.address}</span> : null}</div>}
            {x.note && <div className="small muted pre">{x.note}</div>}
          </div>
          <div className="md-acts">
            {x.address && <a className="qbtn" href={mapsLink(x.address)} target="_blank" rel="noreferrer"><Icon k="compass" size={13} /> Navigate</a>}
            {x.phone && <a className="qbtn" href={'tel:' + x.phone}><Icon k="phone" size={13} /> Call</a>}
            {x.kind === 'ticket' && !x.done && <button className="qbtn" onClick={() => setOpen(x.raw.id)}><Icon k="play" size={13} /> {x.raw.status === 'In progress' ? 'Continue' : 'Open'}</button>}
            {x.kind === 'ticket' && !x.done && planner && <button className="qbtn" onClick={() => setPlanT({ x: x.raw, date: x.date })}>Move</button>}
            {x.kind === 'own' && mine && !x.done && <button className="qbtn" onClick={() => setOwn(x.raw, { date: addDays(x.date, 1) }, 'Moved to ' + fmtDate(addDays(x.date, 1)))}>Tomorrow</button>}
            <button className="qbtn" onClick={() => icsFile([x], x.title)} title="Add to my phone calendar"><Icon k="calendar" size={13} /> Remind me</button>
          </div>
        </li>
      ))}</ul>
    )}
    {mine && pending.length > 0 && (
      <Card title={<>Not done from earlier <Badge tone="amber">{pending.length}</Badge></>} className="md-unplanned">
        <ul className="list">{[...pending].sort((a, b) => a.date.localeCompare(b.date)).map((x) => (
          <li key={x.id}>
            <div className="grow"><b>{x.title}</b><div className="small muted">{x.type || 'To-do'} · {fmtDate(x.date)}</div></div>
            <button className="btn ghost sm" onClick={() => setOwn(x, { date: day }, 'Moved to ' + fmtDate(day))}>Move to {day === today() ? 'today' : fmtDate(day)}</button>
            <button className="btn ghost sm" onClick={() => setOwn(x, { done: true, doneAt: Date.now() }, 'Done')}>Done</button>
          </li>
        ))}</ul>
      </Card>
    )}
    {mine && <DayNote uid={user.id} staffId={user.staffId} day={day} />}
    {unplanned.length > 0 && (
      <Card title={<>Not planned <Badge tone="amber">{unplanned.length}</Badge></>} className="md-unplanned">
        <ul className="list">{unplanned.map((x) => (
          <li key={x.id}>
            <div className="grow"><b>{x.title}</b><div className="small muted">{x.number}{x.clientName ? ' · ' + x.clientName : ''}{x.due ? <span className="danger-text"> · was due {fmtDate(x.due)}</span> : ' · no date'}</div></div>
            <button className="btn ghost sm" onClick={() => setPlanT({ x, date: day })}>Plan</button>
          </li>
        ))}</ul>
      </Card>
    )}
    {open && <TicketLoader id={open} user={user} onClose={() => setOpen(null)} />}
    {planT && <PlanTicket x={planT.x} date={planT.date} staffAll={staffAll} plan={plan} onClose={() => setPlanT(null)} />}
    {form && <TaskForm initial={form} user={user} onClose={() => setForm(null)} />}
    {ownForm && <OwnForm initial={ownForm} user={user} person={person} onClose={() => setOwnForm(null)} />}
  </>);
}

/* A personal diary entry: only you see it, unless you share it with your manager */
function OwnForm({ initial, user, person, onClose }) {
  const [f, setF] = useState({ type: 'To-do', time: '', hours: '', title: '', note: '', client: '', phone: '', address: '', shared: false, ...initial });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const save = () => act(async () => {
    if (!f.title.trim()) throw new Error('Write what it is');
    const data = { type: f.type, date: f.date, time: f.time || '', hours: num(f.hours) || '', title: f.title.trim(), note: (f.note || '').trim(), client: (f.client || '').trim(), phone: (f.phone || '').trim(), address: (f.address || '').trim(), shared: !!f.shared, done: !!f.done, uid: user.id, staffId: user.staffId || '', managerId: person?.reportsTo || null, updatedAt: Date.now() };
    if (f.id) await setQuiet('planner', f.id, data);
    else await addQuiet('planner', data);
  }, f.id ? 'Saved' : 'Added to your day').then(onClose);
  const del = () => act(() => deleteQuiet('planner', f.id), 'Deleted').then(onClose);
  return (
    <Modal title={f.id ? 'My diary — edit' : 'Add to my day — ' + fmtDate(f.date)} onClose={onClose} footer={<>
      {f.id && <button className="btn ghost danger" onClick={del}>Delete</button>}
      <span className="spacer" />
      <button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Save</button>
    </>}>
      <div className="chips">{OWN_TYPES.map((x) => <button key={x} type="button" className={'chip' + (f.type === x ? ' on' : '')} onClick={() => setF((s) => ({ ...s, type: x }))}>{x}</button>)}</div>
      <div className="form-grid">
        <Field label="What *" span={2}><input value={f.title} onChange={set('title')} placeholder="What you need to do" autoFocus /></Field>
        <Field label="Day"><input type="date" value={f.date} onChange={set('date')} /></Field>
        <Field label="Time (optional)"><input type="time" value={f.time} onChange={set('time')} /></Field>
        <Field label="How long (hours)"><input type="number" step="0.5" min="0" value={f.hours} onChange={set('hours')} placeholder="e.g. 1" /></Field>
        <Field label="With / client"><input value={f.client} onChange={set('client')} placeholder="Person or client (optional)" /></Field>
        <Field label="Phone"><input value={f.phone} onChange={set('phone')} inputMode="tel" placeholder="Optional" /></Field>
        <Field label="Place"><input value={f.address} onChange={set('address')} placeholder="Address (optional)" /></Field>
        <Field label="Notes" span={2}><textarea rows={3} value={f.note} onChange={set('note')} placeholder="Anything to remember" /></Field>
      </div>
      <label className="check"><input type="checkbox" checked={!!f.shared} onChange={(e) => setF((s) => ({ ...s, shared: e.target.checked }))} /> Show this to my manager{person?.reportsTo ? '' : ' (and the owner)'}</label>
      <p className="muted small">Your diary is private — nobody else sees it unless you tick this.</p>
    </Modal>
  );
}

/* End-of-day notes: what happened today, ideas, anything for tomorrow (private) */
function DayNote({ uid, staffId, day }) {
  const id = `${staffId || uid}_${day}`;
  const doc = useDoc('dayNotes', id);
  const [text, setText] = useState(null);
  const [saved, setSaved] = useState('');
  React.useEffect(() => { setText(null); setSaved(''); }, [id]);
  const v = text ?? doc?.text ?? '';
  const save = () => {
    if (text === null || text === (doc?.text ?? '')) return;
    setQuiet('dayNotes', id, { uid, staffId: staffId || '', date: day, text, updatedAt: Date.now() }).then(() => setSaved('Saved')).catch(() => setSaved('Could not save — check the internet'));
  };
  return (
    <Card title={<>Notes for {day === today() ? 'today' : fmtDate(day)} <span className="muted small">· private</span></>} className="md-note">
      <textarea rows={3} value={v} onChange={(e) => { setText(e.target.value); setSaved(''); }} onBlur={save} placeholder="What happened today, what to remember for tomorrow…" />
      <div className="muted small">{saved || 'Saved when you tap outside the box'}</div>
    </Card>
  );
}

function TicketLoader({ id, user, onClose }) {
  const x = useDoc('tasks', id);
  if (!x) return null;
  return <TicketView x={{ ...x, id }} user={user} onClose={onClose} />;
}

/* Plan a ticket: day, time, how long, who */
function PlanTicket({ x, date, staffAll, plan, onClose }) {
  const [f, setF] = useState({ due: x.due && x.due >= today() ? x.due : date || today(), time: x.time || '', hours: x.hours || '', sid: x.assigneeStaffId || '' });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const s1 = staffAll.find((y) => y.id === f.sid);
  const leave = f.sid && plan.onLeave(f.sid, f.due);
  const others = f.sid ? plan.forPerson(f.sid, f.due).filter((y) => y.k !== 't' + x.id) : [];
  const busy = plan.load(others);
  const save = () => act(async () => {
    if (!s1) throw new Error('Choose who does it');
    const moved = [x.due !== f.due ? `date ${x.due ? fmtDate(x.due) + ' → ' : ''}${fmtDate(f.due)}` : '', (x.time || '') !== f.time ? `time ${f.time || 'none'}` : '', x.assigneeStaffId !== f.sid ? `given to ${s1.name}` : ''].filter(Boolean).join(', ');
    await updateDoc('tasks', x.id, { due: f.due, time: f.time, hours: num(f.hours) || '', assigneeStaffId: s1.id, assigneeName: s1.name, ...(x.assigneeStaffId !== f.sid ? { assigneeUid: null } : {}), history: [...(x.history || []), { at: Date.now(), by: me()?.name || '', text: 'Planned: ' + (moved || 'no change') }] }, x.number || x.title);
  }, 'Planned').then(onClose);
  return (
    <Modal title={'Plan ' + (x.number || x.title)} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Save</button></>}>
      <p className="small"><b>{x.title}</b>{x.clientName ? ' · ' + x.clientName : ''}</p>
      <div className="form-grid">
        <Field label="Day"><input type="date" value={f.due} onChange={set('due')} /></Field>
        <Field label="Who"><Select options={staffAll.filter((y) => y.active !== false).map((y) => ({ value: y.id, label: y.name }))} value={f.sid} onChange={set('sid')} /></Field>
        <Field label="Time (optional)"><input type="time" value={f.time} onChange={set('time')} /></Field>
        <Field label="How long (hours)"><input type="number" step="0.5" min="0" value={f.hours} onChange={set('hours')} placeholder="e.g. 2" /></Field>
      </div>
      {plan.hol[f.due] && <Note tone="amber">{fmtDate(f.due)} is a holiday: {plan.hol[f.due]}</Note>}
      {leave && <Note tone="red">{s1?.name} is on leave that day.</Note>}
      {s1 && !leave && <p className="muted small">{s1.name} already has {busy} job{busy === 1 ? '' : 's'} that day (limit {plan.limit}).{others.filter((y) => y.time).length ? ' Times taken: ' + others.filter((y) => y.time).map((y) => y.time + (y.hours ? ` (${y.hours} h)` : '')).join(', ') : ''}</p>}
    </Modal>
  );
}

/* ---------- People: one row per person, the week across ---------- */
function PeopleWeek({ user, week, staffAll, myTeam }) {
  const admin = isAdminU(user);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const plan = usePlan(days[0], days[6], { sales: admin || hasAny(user, 'sales') });
  const [dept, setDept] = useState('');
  const [form, setForm] = useState(null);
  const [planT, setPlanT] = useState(null);
  const [open, setOpen] = useState(null);
  const [day, setDay] = useState(today()); // phone
  const filt = useCalFilter();
  const pool = staffAll.filter((x) => x.active !== false && (admin || myTeam.has(x.id) || x.id === user.staffId));
  const depts = [...new Set(pool.map((x) => x.department).filter(Boolean))].sort();
  const people = pool.filter((x) => !dept || x.department === dept).sort((a, b) => (a.department || '').localeCompare(b.department || '') || a.name.localeCompare(b.name));
  const unplanned = plan.unplanned.filter((x) => admin || myTeam.has(x.assigneeStaffId) || x.byUid === user.id);
  const tone = (n) => (n === 0 ? '' : n < plan.limit ? ' ld-ok' : n === plan.limit ? ' ld-full' : ' ld-over');
  // drop a ticket on a person + day
  const drop = (sid, d) => (e) => {
    const id = e.dataTransfer.getData('text/ticket'); if (!id) return; e.preventDefault();
    const x = plan.items.find((y) => y.kind === 'ticket' && y.raw.id === id)?.raw || plan.unplanned.find((y) => y.id === id);
    const s1 = staffAll.find((y) => y.id === sid);
    if (!x || !s1) return;
    if (plan.onLeave(sid, d)) return act(async () => { throw new Error(`${s1.name} is on leave on ${fmtDate(d)}`); });
    if (x.due === d && x.assigneeStaffId === sid) return;
    act(() => updateDoc('tasks', x.id, { due: d, assigneeStaffId: s1.id, assigneeName: s1.name, ...(x.assigneeStaffId !== sid ? { assigneeUid: null, status: x.status === 'In progress' ? 'Open' : x.status } : {}), history: [...(x.history || []), { at: Date.now(), by: me()?.name || '', text: `Moved on the calendar to ${s1.name}, ${fmtDate(d)}` }] }, x.number || x.title), `${x.number || 'Ticket'} → ${s1.name}, ${fmtDate(d)}`);
  };
  const chip = (x) => (
    <button key={x.k} className={'pw-chip k-' + x.kind + (x.done ? ' done' : '') + (x.late ? ' late' : '') + (x.clash ? ' clash' : '')} draggable={x.kind === 'ticket' && !x.done} onDragStart={(e) => e.dataTransfer.setData('text/ticket', x.raw.id)}
      onClick={(e) => { e.stopPropagation(); x.kind === 'ticket' ? setOpen(x.raw.id) : go(x.go); }} title={`${KIND[x.kind]}: ${x.title}${x.client ? ' — ' + x.client : ''}${x.address ? ', ' + x.address : ''}`}>
      {x.time && <b>{x.time}</b>} {x.kind === 'job' ? <Icon k="wrench" size={12} /> : x.kind === 'follow' ? <Icon k="phone" size={12} /> : null}{x.title}{x.client ? <span className="muted"> · {x.client}</span> : null}
    </button>
  );
  return (<>
    <FilterChips f={filt} kinds={['ticket', 'job', ...(admin || hasAny(user, 'sales') ? ['follow'] : [])]} />
    <div className="pw-bar">
      {depts.length > 1 && <select value={dept} onChange={(e) => setDept(e.target.value)}><option value="">All departments</option>{depts.map((d) => <option key={d}>{d}</option>)}</select>}
      <span className="muted small"><span className="ld-key ld-ok" /> under {plan.limit} jobs <span className="ld-key ld-full" /> {plan.limit} <span className="ld-key ld-over" /> more than {plan.limit} a day (Settings → Company)</span>
    </div>
    <div className="pw-wrap">
      {/* Desktop: grid with drag and drop */}
      <Card pad={false} className="cal-desktop pw-grid">
        <div className="cal-wrap">
          <table className="cal pw">
            <thead><tr><th className="cal-team">Person</th>{days.map((d) => <th key={d} className={(d === today() ? 'today ' : '') + (plan.hol[d] ? 'hol' : '')} title={plan.hol[d] || ''}>{dayName(d)}{plan.hol[d] ? <div className="small">{plan.hol[d]}</div> : null}</th>)}</tr></thead>
            <tbody>{people.map((p) => (
              <tr key={p.id}>
                <td className="cal-team"><b>{p.name}</b><div className="muted small">{p.designation || p.department || ''}</div>
                  {p.phone && plan.forPerson(p.id, today()).some((x) => x.kind === 'ticket' && !x.done) && <a className="link small" href={waLink(p.phone, dayListText(p.name, plan.forPerson(p.id, today()).filter((x) => x.kind === 'ticket' && !x.done).map((x) => x.raw)))} target="_blank" rel="noreferrer">Send today’s list</a>}</td>
                {days.map((d) => {
                  const list = plan.forPerson(p.id, d).filter(filt.show); const lv = plan.onLeave(p.id, d);
                  return (
                    <td key={d} className={'cal-cell add' + (d === today() ? ' today' : '') + (lv ? ' on-leave' : plan.hol[d] ? ' hol' : tone(plan.load(list)))} onDragOver={(e) => e.preventDefault()} onDrop={drop(p.id, d)}
                      onClick={(e) => { if (e.target === e.currentTarget && !lv) setForm({ assigneeStaffId: p.id, due: d }); }}>
                      {lv && <div className="pw-leave">On leave</div>}
                      {list.map(chip)}
                    </td>
                  );
                })}
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className="muted small" style={{ padding: '8px 16px' }}>Drag a ticket to another day or person to move it · click an empty box to give a new ticket · colours show how full each person’s day is.</p>
      </Card>
      {/* Phone: pick a day, then each person */}
      <div className="cal-phone">
        <div className="cal-days">{days.map((d) => <button key={d} className={(d === (days.includes(day) ? day : days[0]) ? 'on ' : '') + (d === today() ? 'today' : '')} onClick={() => setDay(d)}><span>{new Date(d).toLocaleDateString('en-IN', { weekday: 'short' })}</span><b>{new Date(d).getDate()}</b></button>)}</div>
        {people.map((p) => {
          const d = days.includes(day) ? day : days[0];
          const list = plan.forPerson(p.id, d).filter(filt.show); const lv = plan.onLeave(p.id, d);
          return (
            <section key={p.id} className={'card cal-p-team' + (lv ? ' on-leave' : tone(plan.load(list)))}>
              <div className="cal-p-head"><div><b>{p.name}</b> <span className="muted small">{plan.load(list)} job{plan.load(list) === 1 ? '' : 's'}{lv ? ' · on leave' : ''}</span></div><button className="btn ghost sm" onClick={() => setForm({ assigneeStaffId: p.id, due: d })}>+ Ticket</button></div>
              {list.length > 0 && <div className="cal-p-list">{list.map((x) => (x.kind === 'ticket' && !x.done ? <div key={x.k} className="cal-move-row">{chip(x)}<button className="btn ghost sm" onClick={() => setPlanT(x.raw)} aria-label={'Move ' + x.title}>Move</button></div> : chip(x)))}</div>}
            </section>
          );
        })}
      </div>
      {unplanned.length > 0 && (
        <Card title={<>Not planned <Badge tone="amber">{unplanned.length}</Badge></>} className="pw-tray">
          <p className="muted small">No date, or past their date. Drag one onto a person and day (or tap Plan).</p>
          {unplanned.sort((a, b) => (a.due || '0').localeCompare(b.due || '0')).map((x) => (
            <div key={x.id} className="pw-tr" draggable onDragStart={(e) => e.dataTransfer.setData('text/ticket', x.id)}>
              <div className="grow"><b>{x.title}</b><div className="small muted">{x.assigneeName}{x.clientName ? ' · ' + x.clientName : ''}{x.due ? <span className="danger-text"> · {fmtDate(x.due)}</span> : ' · no date'}</div></div>
              <button className="btn ghost sm" onClick={() => setPlanT(x)}>Plan</button>
            </div>
          ))}
        </Card>
      )}
    </div>
    {form && <TaskForm initial={form} user={user} onClose={() => setForm(null)} />}
    {planT && <PlanTicket x={planT} date={planT.due && planT.due >= today() ? planT.due : today()} staffAll={staffAll} plan={plan} onClose={() => setPlanT(null)} />}
    {open && <TicketLoader id={open} user={user} onClose={() => setOpen(null)} />}
  </>);
}

function TeamsWeek({ user, week, setWeek }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const teams = useCol('teams').filter((x) => x.active !== false);
  const visits = useCol('visits', [['date', '>=', days[0]], ['date', '<=', days[6]]]);
  const sites = useCol('projects', [['status', '==', 'Order']]);
  const diary = useCol('diary', [['date', '>=', addDays(today(), -30)]]);
  const [newJob, setNewJob] = useState(null);
  const [day, setDay] = useState(today()); // phone view: one day at a time
  const canPlan = hasAny(user, 'projects', 'service');
  const filt = useCalFilter();
  const comp = useCompanyDates(days[0], days[6], user).filter((x) => x.kind !== 'renew');
  const [moveV, setMoveV] = useState(null);
  const compFor = (teamId, d) => (filt.show('company') ? comp.filter((x) => x.date === d && (x.teamId || null) === teamId) : []);
  const compChip = (x) => <button key={x.k} className={'cal-co k-' + x.kind + (x.late ? ' late' : '')} onClick={() => go(x.go)} title={`${x.title} — ${x.client}`}><Icon k={x.kind === 'dispatch' ? 'inventory' : 'check'} size={12} /> {x.client}<span>{x.kind === 'dispatch' ? x.title.replace(' at site', '') : 'Target handover'}</span></button>;
  // the stage each site is at, so next week can be planned from here
  const siteChip = (p) => { const ns = nextStep(p); return <button key={p.id} className="cal-site" onClick={() => go('orders/' + p.id)} title={ns.sub || p.title}><Icon k="site" size={13} /> {p.clientName} · {installPct(p)}%<span className={'cal-stage' + (ns.wait ? ' wait' : '')}>{ns.text}</span></button>; };
  const working = (teamId) => sites.filter((p) => p.teamId === teamId && sent(p, 1) && !p.handoverAt);
  const waiting = (teamId) => sites.filter((p) => p.teamId === teamId && !sent(p, 1));
  const staff = useCol('staff');
  const tks = useCol('tasks', [['due', '>=', days[0]], ['due', '<=', days[6]]]).filter((x) => !x.cancelled);
  const teamOfStaff = (id) => staff.find((s) => s.id === id)?.teamId || null;
  // tickets show in the row of the assignee's team; people without a team get their own row
  const tkFor = (teamId, d) => tks.filter((x) => x.due === d && (teamId === '__tk' ? !teamOfStaff(x.assigneeStaffId) : teamId && teamOfStaff(x.assigneeStaffId) === teamId));
  const tkChip = (x) => <button key={'t' + x.id} className={'cal-tkt' + (['Done', 'Closed'].includes(x.status) ? ' done' : x.due < today() ? ' late' : '')} onClick={() => go('tasks/all/' + x.id)} title={`${x.number || ''} ${x.title}${x.clientName ? ' — ' + x.clientName : ''}`}><Icon k="tasks" size={13} /> {x.title}<span className="muted"> · {(x.assigneeName || '').split(' ')[0]}</span></button>;
  const rows = [...teams, { id: null, name: 'Not assigned', type: '' }, { id: '__tk', name: 'Other tickets', type: 'People not in a team' }];
  const delays = useMemo(() => {
    const m = {};
    diary.filter((d) => d.delay && d.delay !== 'No delay').forEach((d) => { m[d.delay] = (m[d.delay] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [diary]);

  return (
    <>
      <FilterChips f={filt} kinds={['job', 'ticket', ...(comp.length || isAdminU(user) || hasAny(user, 'projects', 'stores') ? ['company'] : [])]} />
      {/* Phone: pick a day, then each team's jobs for that day */}
      <div className="cal-phone">
        <div className="cal-days">{days.map((d) => <button key={d} className={(d === (days.includes(day) ? day : days[0]) ? 'on ' : '') + (d === today() ? 'today' : '')} onClick={() => setDay(d)}><span>{new Date(d).toLocaleDateString('en-IN', { weekday: 'short' })}</span><b>{new Date(d).getDate()}</b></button>)}</div>
        {rows.map((tm) => {
          const d = days.includes(day) ? day : days[0];
          const dv = filt.show('job') ? visits.filter((v) => (v.teamId || null) === tm.id && v.date === d) : [];
          const dd = filt.show('job') ? diary.filter((x) => x.teamId === tm.id && x.date === d) : [];
          const w = tm.id ? working(tm.id) : [];
          const dt = filt.show('ticket') ? tkFor(tm.id, d) : [];
          const dc = compFor(tm.id, d);
          if (tm.id === null && !dv.length && !dc.length) return null;
          if (tm.id === '__tk' && !dt.length) return null;
          return (
            <section key={tm.id || 'none'} className="card cal-p-team">
              <div className="cal-p-head"><div><b>{tm.name}</b>{tm.type && <span className="muted small"> · {tm.type}</span>}</div>
                {canPlan && tm.id && tm.id !== '__tk' && <button className="btn ghost sm" onClick={() => setNewJob({ teamId: tm.id, date: d })}>+ Plan job</button>}</div>
              {w.length > 0 && <div className="cal-sites">{w.map(siteChip)}</div>}
              {dv.length === 0 && dd.length === 0 && dt.length === 0 && dc.length === 0 ? <p className="muted small" style={{ margin: '6px 0 0' }}>No jobs planned</p> : (
                <div className="cal-p-list">
                  {dv.map((v) => { const b = <button key={v.id} className={'cal-job ' + (v.type.startsWith('Breakdown') ? 'red' : v.type.startsWith('AMC') ? 'green' : v.type === 'Site Survey' ? 'purple' : 'blue') + (v.status === 'Done' ? ' done' : '')} onClick={() => go('service/visits/' + v.id)}>{v.status === 'Done' ? '✓ ' : ''}{v.clientName}<span>{v.type.replace(' / Complaint', '').replace('AMC Preventive Visit', 'AMC visit')}{v.title ? ' · ' + v.title : ''}</span></button>;
                    return canPlan && v.status !== 'Done' ? <div key={v.id} className="cal-move-row">{b}<button className="btn ghost sm" onClick={() => setMoveV(v)} aria-label={'Move ' + v.clientName}>Move</button></div> : b; })}
                  {dc.map(compChip)}
                  {dd.map((x) => <button key={x.id} className={'cal-diary' + (x.delay && x.delay !== 'No delay' ? ' late' : '')} onClick={() => go('orders/' + x.projectId)}><Icon k="diary" size={13} /> {x.clientName}<span>{x.men ? x.men + ' men · ' : ''}{x.work}</span></button>)}
                  {dt.map(tkChip)}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <Card pad={false} className="cal-desktop">
        <div className="cal-wrap">
          <table className="cal">
            <thead><tr><th className="cal-team">Team</th>{days.map((d) => <th key={d} className={d === today() ? 'today' : ''}>{dayName(d)}</th>)}</tr></thead>
            <tbody>{rows.map((tm) => {
              const tv = filt.show('job') ? visits.filter((v) => (v.teamId || null) === tm.id) : [];
              if (tm.id === null && !tv.length && !days.some((d) => compFor(null, d).length)) return null;
              if (tm.id === '__tk' && !days.some((d) => tkFor('__tk', d).length)) return null;
              const w = tm.id ? working(tm.id) : [];
              const wt = tm.id ? waiting(tm.id) : [];
              return (
                <tr key={tm.id || 'none'}>
                  <td className="cal-team"><b>{tm.name}</b>{tm.type && <div className="muted small">{tm.type}</div>}
                    {w.length > 0 && <div className="cal-sites">{w.map(siteChip)}</div>}
                    {wt.length > 0 && <div className="cal-sites wait">{wt.map(siteChip)}</div>}
                  </td>
                  {days.map((d) => {
                    const dv = tv.filter((v) => v.date === d);
                    const dd = filt.show('job') ? diary.filter((x) => x.teamId === tm.id && x.date === d) : [];
                    return (
                      <td key={d} className={(d === today() ? 'today ' : '') + (canPlan && tm.id && tm.id !== '__tk' ? 'cal-cell add' : 'cal-cell')} onClick={(e) => { if (canPlan && tm.id && tm.id !== '__tk' && e.target === e.currentTarget) setNewJob({ teamId: tm.id, date: d }); }}
                        onDragOver={(e) => { if (canPlan && tm.id && tm.id !== '__tk') e.preventDefault(); }}
                        onDrop={(e) => { const vid = e.dataTransfer.getData('text/visit'); const v = visits.find((x) => x.id === vid); if (!v || !tm.id || tm.id === '__tk') return; e.preventDefault(); if (v.date === d && v.teamId === tm.id) return; act(() => updateDoc('visits', v.id, { date: d, teamId: tm.id, teamName: tm.name }, v.title), `Moved to ${tm.name}, ${fmtDate(d)}`); }}>
                        {dv.map((v) => <button key={v.id} draggable={canPlan && v.status !== 'Done'} onDragStart={(e) => e.dataTransfer.setData('text/visit', v.id)} className={'cal-job ' + (v.type.startsWith('Breakdown') ? 'red' : v.type.startsWith('AMC') ? 'green' : v.type === 'Site Survey' ? 'purple' : 'blue') + (v.status === 'Done' ? ' done' : '')} onClick={() => go('service/visits/' + v.id)} title={v.title}>{v.status === 'Done' ? '✓ ' : ''}{v.clientName}<span>{v.type.replace(' / Complaint', '').replace('AMC Preventive Visit', 'AMC visit')}</span></button>)}
                        {dd.map((x) => <button key={x.id} className={'cal-diary' + (x.delay && x.delay !== 'No delay' ? ' late' : '')} onClick={() => go('orders/' + x.projectId)} title={x.work}><Icon k="diary" size={13} /> {x.clientName}<span>{x.men ? x.men + ' men' : ''}{x.hours ? ' · ' + x.hours + ' h' : ''}{x.delay && x.delay !== 'No delay' ? ' · ' + x.delay : ''}</span></button>)}
                        {filt.show('ticket') && tkFor(tm.id, d).map(tkChip)}
                        {compFor(tm.id, d).map(compChip)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}</tbody>
          </table>
        </div>
        <p className="muted small pad-x" style={{ padding: '8px 16px' }}>Click an empty box to plan a job for that team and day. Drag a job to another day or team to move it. Site icon = installation site the team is working on · Diary icon = site diary sent from the phone.</p>
      </Card>
      <Card title="Delays reported in the last 30 days">
        {delays.length === 0 ? <Empty>No delays reported</Empty> : <ul className="list">{delays.map(([r, n]) => <li key={r}><span>{r}</span><b>{n} day{n > 1 ? 's' : ''}</b></li>)}</ul>}
      </Card>
      {newJob && <VisitForm initial={newJob} onClose={() => setNewJob(null)} />}
      {moveV && <MoveVisit v={moveV} teams={teams} onClose={() => setMoveV(null)} />}
    </>
  );
}

/* Phone: move a site job to another day or team (drag and drop is for computers) */
function MoveVisit({ v, teams, onClose }) {
  const [f, setF] = useState({ date: v.date, teamId: v.teamId || '' });
  const save = () => act(async () => {
    const tm = teams.find((x) => x.id === f.teamId);
    if (!tm) throw new Error('Choose the team');
    await updateDoc('visits', v.id, { date: f.date, teamId: tm.id, teamName: tm.name }, v.title || v.clientName);
  }, 'Job moved').then(onClose);
  return (
    <Modal title={'Move job — ' + v.clientName} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Move</button></>}>
      <p className="small">{v.type}{v.title ? ' · ' + v.title : ''}</p>
      <div className="form-grid">
        <Field label="Day"><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Team"><Select options={teams.map((x) => ({ value: x.id, label: x.name }))} value={f.teamId} onChange={(e) => setF({ ...f, teamId: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

/* ---------- Month: everything at a glance, tap a day for the list ---------- */
const monthStart = (d) => d.slice(0, 8) + '01';
function MonthCal({ user, staffAll, myTeam, planner }) {
  const admin = isAdminU(user);
  const [month, setMonth] = useState(monthStart(today()));
  const [day, setDay] = useState(today());
  const [open, setOpen] = useState(null);
  const filt = useCalFilter();
  const start = mondayOf(month);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const plan = usePlan(days[0], days[41], { sales: admin || hasAny(user, 'sales'), accounts: admin || hasAny(user, 'accounts') });
  const comp = useCompanyDates(days[0], days[41], user);
  const ownKey = user.staffId ? ['staffId', '==', user.staffId] : ['uid', '==', user.id];
  const ownRows = useCol('planner', [ownKey, ['date', '>=', days[0]], ['date', '<=', days[41]]]);
  // whose work: planners see their people (the Admin sees everyone); others see their own
  const scope = admin ? null : new Set([user.staffId, ...(planner ? [...myTeam] : [])].filter(Boolean));
  const mineOnly = (x) => !scope || x.staffIds.some((id) => scope.has(id)) || (x.kind === 'follow' && hasAny(user, 'sales') && (admin || x.staffIds.includes(user.staffId))) || (x.kind === 'pay' && hasAny(user, 'accounts'));
  const name = (id) => staffAll.find((x) => x.id === id)?.name || '';
  const items = useMemo(() => {
    const out = plan.items.filter((x) => mineOnly(x)).map((x) => ({ ...x }));
    out.push(...comp);
    ownRows.forEach((x) => out.push({ k: 'o' + x.id, kind: 'own', date: x.date, time: x.time || '', title: x.title, staffIds: [], done: !!x.done, raw: x, go: 'calendar' }));
    plan.leaves.filter((l) => !scope || scope.has(l.staffId)).forEach((l) => {
      for (let d = l.from < days[0] ? days[0] : l.from; d <= l.to && d <= days[41]; d = addDays(d, 1)) out.push({ k: 'l' + l.id + d, kind: 'leave', date: d, time: '', title: (l.staffName || name(l.staffId)) + ' on leave', staffIds: [l.staffId], raw: l, go: 'staff' });
    });
    return out;
  }, [plan, comp, ownRows]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = items.filter(filt.show);
  const on = (d) => plan.sortDay(shown.filter((x) => x.date === d));
  const kinds = [...new Set(items.map((x) => groupOf(x.kind)))];
  const mLabel = new Date(month).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const list = on(day);
  const goMonth = (n) => { const d = new Date(month); d.setMonth(d.getMonth() + n); const m = d.toISOString().slice(0, 8) + '01'; setMonth(m); setDay(m <= today() && today() < addDays(m, 31) ? today() : m); };
  return (<>
    <div className="mc-bar">
      <button className="btn ghost" onClick={() => goMonth(-1)} aria-label="Previous month">‹</button>
      <h3>{mLabel}</h3>
      <button className="btn ghost" onClick={() => goMonth(1)} aria-label="Next month">›</button>
      <button className="btn ghost sm" onClick={() => { setMonth(monthStart(today())); setDay(today()); }}>This month</button>
    </div>
    <FilterChips f={filt} kinds={kinds} />
    <Card pad={false} className="mc-card">
      <div className="mc-grid" role="grid" aria-label={mLabel}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => <div key={w} className="mc-wd" role="columnheader">{w}</div>)}
        {days.map((d) => {
          const l = on(d); const open2 = l.filter((x) => !x.done);
          const cls = 'mc-day' + (d.slice(0, 7) !== month.slice(0, 7) ? ' out' : '') + (d === today() ? ' today' : '') + (d === day ? ' sel' : '') + (plan.hol[d] ? ' hol' : '');
          return (
            <button key={d} type="button" role="gridcell" className={cls} onClick={() => setDay(d)} aria-label={`${fmtDate(d)}: ${open2.length} item${open2.length === 1 ? '' : 's'}${plan.hol[d] ? ', holiday ' + plan.hol[d] : ''}`}>
              <span className="mc-n">{new Date(d).getDate()}</span>
              {plan.hol[d] && <span className="mc-hol">{plan.hol[d]}</span>}
              <span className="mc-items">{l.slice(0, 3).map((x) => <span key={x.k} className={'mc-it k-' + x.kind + (x.done ? ' done' : '') + (x.late ? ' late' : '')}>{x.kind === 'leave' ? x.title : x.client || x.title}</span>)}{l.length > 3 && <span className="mc-more">+{l.length - 3} more</span>}</span>
              <span className="mc-dots" aria-hidden="true">{[...new Set(l.map((x) => x.kind))].slice(0, 4).map((k) => <i key={k} className={'k-' + k} />)}{l.length > 0 && <b>{l.length}</b>}</span>
            </button>
          );
        })}
      </div>
    </Card>
    <Card title={`${day === today() ? 'Today' : dayName(day)}${plan.hol[day] ? ' · ' + plan.hol[day] : ''}`}>
      {list.length === 0 ? <p className="muted small">Nothing on this day{items.some((x) => x.date === day) ? ' (some items are hidden by the filters)' : ''}.</p> : (
        <ul className="md-list">{list.map((x) => (
          <li key={x.k} className={'md-item k-' + x.kind + (x.done ? ' done' : '') + (x.late ? ' late' : '')} onClick={() => (x.kind === 'ticket' ? setOpen(x.raw.id) : go(x.go))}>
            <div className="md-time">{x.time || '—'}</div>
            <div className="grow"><div className="md-kind">{KIND[x.kind]}{x.no ? ' · ' + x.no : ''}{x.who ? ' · ' + x.who : ''}{x.late ? ' · Overdue' : ''}{x.done ? ' · Done' : ''}</div><b>{x.title}</b>{x.client && <div className="small">{x.client}</div>}</div>
          </li>
        ))}</ul>
      )}
    </Card>
    {open && <TicketLoader id={open} user={user} onClose={() => setOpen(null)} />}
  </>);
}

/* ---------- Daily site diary ---------- */
export function DiaryForm({ p, teamId, onClose }) {
  const id = `${p.id}_${today()}`;
  const existing = useCol('diary', [['projectId', '==', p.id], ['date', '==', today()], ...(teamId ? [['teamId', '==', teamId]] : [])])[0];
  const [f, setF] = useState(null);
  const v = f || { men: existing?.men || '', hours: existing?.hours || '8', work: existing?.work || '', delay: existing?.delay || 'No delay', delayNote: existing?.delayNote || '' };
  const set = (k) => (e) => setF({ ...v, [k]: e.target.value });
  const save = async () => {
    if (!v.work.trim()) return act(async () => { throw new Error(t('Write what work was done today')); });
    await act(async () => {
      await setDoc('diary', id, { ...v, men: num(v.men) || '', hours: num(v.hours) || '', projectId: p.id, clientId: p.clientId, clientName: p.clientName, projectCode: p.code, teamId: p.teamId || teamId || null, teamName: p.teamName || '', date: today(), by: me()?.name || '', at: Date.now() }, true, 'Site diary');
      if (!existing) await postActivity({ projectId: p.id, clientId: p.clientId, text: `Site diary ${fmtDate(today())}: ${v.work.trim()}${v.delay && v.delay !== 'No delay' ? ` — delay: ${v.delay}${v.delayNote ? ' (' + v.delayNote + ')' : ''}` : ''}`, visibleToClient: false, teamId: p.teamId || teamId || null, kind: 'diary' });
    }, t('Diary saved'));
    onClose();
  };
  return (
    <Modal title={t("Today's site diary") + ' — ' + fmtDate(today())} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>{t('Cancel')}</button><button className="btn" onClick={save}>{t('Save diary')}</button></>}>
      <div className="form-grid">
        <Field label={t('Men at site')}><input type="number" inputMode="numeric" value={v.men} onChange={set('men')} /></Field>
        <Field label={t('Hours worked')}><input type="number" inputMode="decimal" value={v.hours} onChange={set('hours')} /></Field>
        <Field label={t('Work done today')} span={2}><textarea rows={3} value={v.work} onChange={set('work')} placeholder={t('What work was done today, and up to which floor')} /></Field>
        <Field label={t('Any delay?')}><Select options={DELAYS} placeholder={false} value={v.delay} onChange={set('delay')} /></Field>
        {v.delay !== 'No delay' && <Field label={t('Delay details')}><input value={v.delayNote} onChange={set('delayNote')} /></Field>}
      </div>
    </Modal>
  );
}

export function DiaryCard({ p }) {
  const entries = useCol('diary', [['projectId', '==', p.id]]);
  if (!entries.length) return null;
  const list = [...entries].sort((a, b) => (a.date < b.date ? 1 : -1));
  const lost = list.filter((x) => x.delay && x.delay !== 'No delay');
  const manDays = list.reduce((s, x) => s + (num(x.men) || 0), 0);
  return (
    <Card title={<>Site diary <Badge tone="grey">{list.length} day{list.length > 1 ? 's' : ''}</Badge>{lost.length > 0 && <> <Badge tone="red">{lost.length} delay day{lost.length > 1 ? 's' : ''}</Badge></>}</>}>
      <p className="muted small">{manDays ? `${manDays} man-days on site` : ''}{lost.length ? ` · main delay: ${Object.entries(lost.reduce((m, x) => ({ ...m, [x.delay]: (m[x.delay] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1])[0][0]}` : ''}</p>
      <ul className="list">{list.slice(0, 14).map((x) => (
        <li key={x.id}><div><b>{fmtDate(x.date)}</b> <span className="muted small">{x.men ? x.men + ' men' : ''}{x.hours ? ' · ' + x.hours + ' h' : ''} · {x.by}</span><div className="small">{x.work}</div>{x.delay && x.delay !== 'No delay' && <div className="small danger-text">Delay: {x.delay}{x.delayNote ? ' — ' + x.delayNote : ''}</div>}</div></li>
      ))}</ul>
    </Card>
  );
}
