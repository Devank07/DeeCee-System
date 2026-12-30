import { reportsUnder } from '../org';
import { Icon } from '../icons';
// Team tools: tasks between staff, leave requests, salary slips, monthly performance.
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { logoUrl, useDoc, useCol, PageHeader, Card, Badge, Modal, Field, Select, useForm, act, go, Empty, DataTable, Tabs, PrintFrame, useSettings, Stat, Note, SignaturePad, WaIcon, PhotoViewer } from '../ui';
import { addDoc, updateDoc, setDoc, deleteDoc, getOne, queryOnce, me, nextNumber } from '../data';
import { today, addDays, fmtDate, fmtDateTime, num, inr, daysUntil, amountInWords, mapsLink, compressImage, addrLine, waLink, addMonths } from '../utils';
import { COMPANY_DEFAULTS } from '../proposal';
import { Letterhead } from './HandoverPack';
import { useOnceADay } from '../clientRef';
import { holidaysOf, dayLimitOf } from './Calendar';
import { InvoiceForm } from './shared';
import { hasAny, isAdminU, isOfficeU } from '../roles';
import { t } from '../i18n';

const mine = (task, user) => (user.staffId && task.assigneeStaffId === user.staffId) || task.assigneeUid === user.id;
// Ticket life: Open → In progress (worker started) → Done (worker reported, waiting for the giver to check) → Closed
export const ACTIVE_T = ['Open', 'In progress'];
export const isActiveT = (x) => ACTIVE_T.includes(x.status || 'Open') && !x.cancelled;
const isActive = isActiveT;
export const isLateT = (x) => isActive(x) && x.due && x.due < today();
const isLate = isLateT;
const TONE = { Open: 'blue', 'In progress': 'amber', Done: 'green', Closed: 'grey' };
const statusLabel = (x) => (x.cancelled ? 'Cancelled' : x.status === 'Done' ? 'Done — to check' : x.status || 'Open');
const canManage = (x, user) => isAdminU(user) || x.byUid === user.id;
const step = (text) => ({ at: Date.now(), by: me()?.name || '', text });
const mins = (a, b) => { const m = Math.round((b - a) / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const mapUrl = (l) => `https://www.google.com/maps?q=${l.lat},${l.lng}`;
// where the phone is right now (null if the worker says no or there is no signal)
const here = () => new Promise((resolve) => {
  if (!navigator.geolocation) return resolve(null);
  navigator.geolocation.getCurrentPosition((p) => resolve({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy) }), () => resolve(null), { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 });
});

// Ticket types from Settings: "Name | step; step | photo sign"
export const ticketTypesOf = (company) => String(company.ticketTypes || COMPANY_DEFAULTS.ticketTypes).split('\n').map((l) => l.split('|')).filter((a) => a[0].trim())
  .map(([n, steps = '', need = '']) => ({ name: n.trim(), steps: steps.split(';').map((x) => x.trim()).filter(Boolean), photo: /photo/i.test(need), sign: /sign/i.test(need) }));
const REPEATS = { '': 'Does not repeat', daily: 'Every day', weekly: 'Every week (same weekday)', monthly: 'Every month (same date)' };
export const repeatLabel = (r) => (r.every === 'months' ? (Number(r.months) === 1 ? 'Every month' : `Every ${r.months} months`) : REPEATS[r.every] || '') + (r.endDate ? ` till ${fmtDate(r.endDate)}` : '');

/* ================= TASKS (tickets) ================= */
const lateDays = (x) => (x.due ? -daysUntil(x.due) : 0);
const staffPhone = (staff, id) => staff.find((s) => s.id === id)?.phone || '';
// WhatsApp nudge to the worker about one ticket
const remindText = (x) => {
  const where = [x.clientName, x.address].filter(Boolean).join(', ');
  const when = isLate(x) ? `was due on ${fmtDate(x.due)} (${lateDays(x)} days late)` : x.due === today() ? 'is due today' : x.due ? `is due on ${fmtDate(x.due)}` : 'is pending';
  return `${(x.assigneeName || '').split(' ')[0]}, ticket ${x.number || ''}: ${x.title}${where ? ' at ' + where : ''} ${when}. Please finish it and send the report in the app.`;
};
// The day's list for one person, to send on WhatsApp in the morning
export const dayListText = (name, rows) => {
  const line = (x, i) => `${i + 1}. ${x.time ? x.time + ' ' : ''}${x.title}${x.clientName ? ' — ' + x.clientName : ''}${x.address ? ', ' + x.address : ''}${x.phone ? ' (' + x.phone + ')' : ''}${isLate(x) ? ' [' + lateDays(x) + 'd late]' : ''}${x.priority === 'High' ? ' [URGENT]' : ''}`;
  return `Good morning ${name.split(' ')[0]}, your work for ${fmtDate(today())}:\n${rows.map(line).join('\n')}\n\nOpen the app to start each one and send the report when done.`;
};
export const routeUrl = (rows) => { const stops = rows.map((x) => x.address).filter(Boolean).slice(0, 9); return stops.length ? 'https://www.google.com/maps/dir/' + stops.map((a) => encodeURIComponent(a)).join('/') : null; };
const forToday = (rows) => rows.filter((x) => isActive(x) && (!x.due || x.due <= today())).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || (a.priority === 'High' ? -1 : 1));

export default function Tasks({ user, params }) {
  const admin = isAdminU(user);
  const [state, setState] = useState('active'); // active | check | closed
  const [since, setSince] = useState(30); // closed: last N days (0 = all)
  // open and done tickets live; closed ones only when that tab is open, and only for the chosen period
  const openT = useCol('tasks', [['status', 'in', ['Open', 'In progress', 'Done']]]);
  const cut = since ? new Date(addDays(today(), -since) + 'T00:00:00').getTime() : 0;
  const closedT = useCol('tasks', since ? [['status', '==', 'Closed'], ['closedAt', '>=', cut]] : [['status', '==', 'Closed']], state === 'closed');
  const doneToday = useCol('tasks', [['doneAt', '>=', new Date(today() + 'T00:00:00').getTime()]]);
  const tasks = state === 'closed' ? [...openT, ...closedT] : openT;
  const linked = useDoc('tasks', params[1] || null);
  const staffAll = useCol('staff');
  const repeats = useCol('taskRepeats');
  const myTeam = reportsUnder(user.staffId, staffAll);
  const seeLoad = admin || myTeam.size > 0;
  const [view, setView] = useState(['by-me', 'team', 'repeat'].includes(params[0]) || (params[0] === 'all' && admin) ? params[0] : seeLoad && !params[0] ? (admin ? 'all' : 'team') : 'mine');
  const [form, setForm] = useState(null);
  const [open, setOpen] = useState(params[1] || null);
  const [who, setWho] = useState('');
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [urgent, setUrgent] = useState(false);
  const route = params.join('/');
  useEffect(() => {
    if (['mine', 'by-me', 'team', 'repeat'].includes(params[0]) || (params[0] === 'all' && admin)) setView(params[0]);
    if (params[1]) { setOpen(params[1]); setState('active'); }
  }, [route]); // eslint-disable-line react-hooks/exhaustive-deps
  const lists = {
    mine: tasks.filter((x) => mine(x, user)),
    'by-me': tasks.filter((x) => x.byUid === user.id),
    team: tasks.filter((x) => myTeam.has(x.assigneeStaffId) || x.byUid === user.id),
    all: tasks,
  };
  const scope = admin ? tasks : lists.team;
  const inState = (x) => (state === 'active' ? isActive(x) : state === 'check' ? x.status === 'Done' && !x.cancelled : x.status === 'Closed' || x.cancelled);
  const ql = q.trim().toLowerCase();
  const rows = (lists[view] || []).filter(inState)
    .filter((x) => !who || x.assigneeStaffId === who)
    .filter((x) => !type || (x.type || 'General') === type)
    .filter((x) => !urgent || x.priority === 'High')
    .filter((x) => !ql || `${x.number} ${x.title} ${x.clientName} ${x.address} ${x.phone} ${x.assigneeName}`.toLowerCase().includes(ql))
    .sort(state === 'active' ? (a, b) => (a.due || '9').localeCompare(b.due || '9') || (b.createdAt || 0) - (a.createdAt || 0) : (a, b) => (b.closedAt || b.doneAt || 0) - (a.closedAt || a.doneAt || 0));
  const myOpen = lists.mine.filter(isActive);
  const toCheck = lists['by-me'].filter((x) => x.status === 'Done' && !x.cancelled);
  const openTicket = tasks.find((x) => x.id === open) || (linked?.status === 'Closed' && open === params[1] ? { ...linked, id: params[1] } : null);
  const myRepeats = repeats.filter((r) => admin || r.byUid === user.id);
  const manage = (x) => canManage(x, user) || (seeLoad && (admin || myTeam.has(x.assigneeStaffId)));
  const types = [...new Set(tasks.map((x) => x.type || 'General'))];
  const pickWho = (id) => { setWho(who === id ? '' : id); if (view === 'mine' || view === 'by-me') setView(admin ? 'all' : 'team'); setState('active'); };
  const show = (v, st) => { setView(v); setState(st); setWho(''); };
  return (
    <div className="page">
      <PageHeader title="Tasks" sub="Tickets for daily work: client, address, who does it — and their report when it's done" actions={<>
        <button className={'btn ghost' + (view === 'repeat' ? ' on' : '')} onClick={() => setView(view === 'repeat' ? (seeLoad ? (admin ? 'all' : 'team') : 'mine') : 'repeat')}>Repeating ({myRepeats.filter((r) => r.active !== false).length})</button>
        <button className="btn" onClick={() => setForm({})}>+ New ticket</button>
      </>} />
      {seeLoad ? (
        <div className="stats">
          <Stat label={admin ? 'Overdue — everyone' : 'Overdue — my team'} value={scope.filter(isLate).length} tone={scope.some(isLate) ? 'red' : 'green'} sub={scope.some(isLate) ? `${scope.filter((x) => isLate(x) && lateDays(x) >= 2).length} late 2+ days` : 'Nothing late'} onClick={() => { show(admin ? 'all' : 'team', 'active'); }} />
          <Stat label="Due today" value={scope.filter((x) => isActive(x) && x.due === today()).length} sub={`${scope.filter((x) => x.status === 'In progress').length} being worked on now`} onClick={() => show(admin ? 'all' : 'team', 'active')} />
          <Stat label="Done — waiting for my check" value={toCheck.length} tone={toCheck.length ? 'amber' : ''} sub="Read the report and close" onClick={() => show('by-me', 'check')} />
          <Stat label="Done today" value={doneToday.filter((x) => !x.cancelled && (admin || myTeam.has(x.assigneeStaffId) || x.byUid === user.id)).length} tone="green" sub={myOpen.length ? `${myOpen.length} open for me` : 'Nothing open for me'} onClick={() => show(admin ? 'all' : 'team', 'check')} />
        </div>
      ) : (
        <div className="stats">
          <Stat label="My open tickets" value={myOpen.length} tone={myOpen.some(isLate) ? 'red' : ''} sub={`${myOpen.filter(isLate).length} overdue`} onClick={() => show('mine', 'active')} />
          <Stat label="Done — waiting for my check" value={toCheck.length} tone={toCheck.length ? 'green' : ''} sub="Read the report and close" onClick={() => show('by-me', 'check')} />
          <Stat label="Given by me, still open" value={lists['by-me'].filter(isActive).length} sub={`${lists['by-me'].filter(isLate).length} overdue`} onClick={() => show('by-me', 'active')} />
        </div>
      )}
      {seeLoad && view !== 'repeat' && <Workload tasks={scope} staff={staffAll} who={who} onPick={pickWho} />}
      {view === 'repeat' ? <RepeatList rows={myRepeats} /> : (<>
        <div className="row between wrap tk-bar">
          <Tabs value={view} onChange={(v) => { setView(v); setWho(''); }} tabs={[{ key: 'mine', label: `For me (${myOpen.length})` }, { key: 'by-me', label: 'Given by me' }, ...(myTeam.size ? [{ key: 'team', label: 'My team' }] : []), ...(admin ? [{ key: 'all', label: 'Everyone' }] : [])]} />
          <div className="chips">
            {[['active', 'Open'], ['check', `Done — to check${toCheck.length ? ' (' + toCheck.length + ')' : ''}`], ['closed', 'Closed']].map(([k, n]) => <button key={k} className={'chip' + (state === k ? ' on' : '')} onClick={() => setState(k)}>{n}</button>)}
          </div>
        </div>
        <div className="tk-filters">
          <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search client, address, ticket no., person" />
          {types.length > 1 && <select value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option>{types.map((x) => <option key={x}>{x}</option>)}</select>}
          <label className="check"><input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} /> Urgent only</label>
          {state === 'closed' && <select value={since} onChange={(e) => setSince(Number(e.target.value))}><option value={7}>Closed in last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 3 months</option><option value={0}>All closed</option></select>}
          {who && <button className="chip on" onClick={() => setWho('')}>{staffAll.find((s) => s.id === who)?.name} ✕</button>}
        </div>
        <Card pad={false}>
          {rows.length === 0 ? <Empty icon="tasks" title={q || who || type || urgent ? 'No tickets match' : state === 'active' ? 'No open tickets' : state === 'check' ? 'Nothing waiting for a check' : 'No closed tickets'}>{state === 'active' && !q ? 'Give work with “+ New ticket”: client, address, who does it and what.' : ''}</Empty>
            : <TaskList rows={rows} user={user} onOpen={(x) => setOpen(x.id)} showWho={view !== 'mine'} grouped={state === 'active'} staff={staffAll} canAct={manage} />}
        </Card>
      </>)}
      {form && <TaskForm initial={form} user={user} onClose={() => setForm(null)} />}
      {openTicket && open && <TicketView x={openTicket} user={user} canAct={manage(openTicket)} onClose={() => setOpen(null)} onEdit={(x) => { setOpen(null); setForm(x); }} />}
    </div>
  );
}

/* Today per person: small chips — tap one to see only their tickets, send them the day's list, or open their route */
function Workload({ tasks, staff, who, onPick }) {
  const t0 = today();
  const by = {};
  tasks.filter(isActive).forEach((x) => {
    const k = x.assigneeStaffId || x.assigneeName || '—';
    const r = (by[k] ||= { id: x.assigneeStaffId, name: x.assigneeName || '—', open: 0, today: 0, late: 0, rows: [] });
    r.open++; r.rows.push(x); if (x.due === t0) r.today++; if (isLate(x)) r.late++;
  });
  const rows = Object.values(by).sort((a, b) => b.late - a.late || b.open - a.open);
  if (!rows.length) return null;
  const cur = rows.find((r) => r.id === who);
  const todays = cur ? forToday(cur.rows) : [];
  const phone = cur ? staffPhone(staff, cur.id) : '';
  const route = routeUrl(todays);
  return (
    <div className="workload">
      <div className="wl-chips">
        <span className="muted small">Today per person</span>
        {rows.map((r) => (
          <button key={r.id || r.name} className={'wl-chip' + (r.late ? ' late' : '') + (who === r.id ? ' on' : '')} onClick={() => onPick(r.id)}>
            <b>{r.name}</b> <span>{r.open}{r.today ? ` · ${r.today} today` : ''}</span>{r.late > 0 && <span className="wl-late">{r.late} late</span>}
          </button>
        ))}
      </div>
      {cur && (
        <div className="wl-act">
          <span><b>{cur.name}</b> · {todays.length} for today{cur.late ? `, ${cur.late} overdue` : ''}</span>
          {todays.length > 0 && (phone
            ? <a className="btn sm wa-btn" href={waLink(phone, dayListText(cur.name, todays))} target="_blank" rel="noreferrer"><WaIcon /> Send today’s list</a>
            : <span className="muted small">No phone in their staff record — add it to send the list on WhatsApp</span>)}
          {route && <a className="btn ghost sm" href={route} target="_blank" rel="noreferrer"><Icon k="compass" size={14} /> Route on map</a>}
          {phone && <a className="btn ghost sm" href={'tel:' + phone}><Icon k="phone" size={14} /> Call</a>}
        </div>
      )}
    </div>
  );
}

const GROUPS = [
  ['late', 'Overdue', (x) => isLate(x)],
  ['today', 'Today', (x) => x.due === today()],
  ['next', 'Upcoming', (x) => x.due && x.due > today()],
  ['none', 'No due date', (x) => !x.due],
];

export function TaskList({ rows, user, onOpen, showWho, compact, grouped, staff = [], canAct }) {
  const [view, setView] = useState(null);
  const [quick, setQuick] = useState(null); // { k: 'move' | 'give', rows }
  const [sel, setSel] = useState(() => new Set());
  const pick = (x) => (onOpen ? onOpen(x) : setView(x.id));
  const cur = rows.find((x) => x.id === view);
  const act1 = canAct || (() => false);
  const pickable = (x) => act1(x) && (isActive(x) || (x.status === 'Done' && !x.cancelled));
  const selectable = !!canAct && rows.some(pickable);
  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const picked = rows.filter((x) => sel.has(x.id));
  const stop = (e) => e.stopPropagation();
  const item = (x) => {
    const can = act1(x) && isActive(x);
    const canPick = pickable(x);
    const ph = staffPhone(staff, x.assigneeStaffId);
    return (
      <li key={x.id} className={(x.status === 'Closed' || x.cancelled ? 'done ' : '') + (isLate(x) ? 'late' : '')} onClick={() => pick(x)}>
        {selectable && <input type="checkbox" className="tk-sel" disabled={!canPick} checked={sel.has(x.id)} onClick={stop} onChange={() => toggle(x.id)} aria-label="Select ticket" />}
        <div className="grow">
          <div className="tk-top"><span className="tk-no">{x.number || 'Task'}</span><Badge tone={x.cancelled ? 'grey' : TONE[x.status || 'Open']}>{t(statusLabel(x))}</Badge>{x.type && x.type !== 'General' && <span className="tk-type">{x.type}</span>}{x.priority === 'High' && <Badge tone="red">{t('Urgent')}</Badge>}{x.repeatId && <span className="tk-type">{t('Repeating')}</span>}</div>
          <b>{x.title}</b>
          {(x.clientName || x.address) && <div className="small">{x.clientName}{x.address ? <span className="muted"> · {x.address}</span> : null}</div>}
          <div className="muted small">
            {x.due && <span className={isLate(x) ? 'danger-text' : ''}>{x.due === today() ? t('Today') : daysUntil(x.due) === 1 ? t('Tomorrow') : fmtDate(x.due)}{x.time ? ' ' + x.time : ''}{isLate(x) ? ` (${lateDays(x)}d late)` : ''}</span>}
            {showWho && <> · {t('for')} <b>{x.assigneeName}</b></>}{!compact && x.byName && x.byUid !== user.id && <> · {t('from')} {x.byName}</>}
            {x.checklist?.length > 0 && <> · {x.checklist.filter((c) => c.done).length}/{x.checklist.length} {t('steps')}</>}
          </div>
          {['Done', 'Closed'].includes(x.status) && !x.cancelled && x.report && <div className="small tk-report">{x.report}</div>}
          {x.status === 'Closed' && <div className="muted small">{x.cancelled ? t('Cancelled') : t('Closed')}{x.closedBy ? ' ' + t('by') + ' ' + x.closedBy : ''}{x.closedAt ? ' · ' + fmtDateTime(x.closedAt) : ''}{x.doneBy && !x.cancelled ? ' · ' + t('work by') + ' ' + x.doneBy : ''}{x.photos?.length ? ` · ${x.photos.length} ${x.photos.length > 1 ? t('photos') : t('photo')}` : ''}{x.signature ? ' · ' + t('signed') : ''}</div>}
          {(can || (x.phone && isActive(x))) && !compact && (
            <div className="tk-quick" onClick={stop}>
              {can && ph && <a className="qbtn" href={waLink(ph, remindText(x))} target="_blank" rel="noreferrer" title="Remind on WhatsApp"><WaIcon /> {t('Remind')}</a>}
              {x.phone && isActive(x) && <a className="qbtn" href={'tel:' + x.phone} title="Call the client"><Icon k="phone" size={13} /> {t('Call client')}</a>}
              {can && <button className="qbtn" onClick={() => setQuick({ k: 'move', rows: [x] })}><Icon k="calendar" size={13} /> {t('Move date')}</button>}
              {can && staff.length > 0 && <button className="qbtn" onClick={() => setQuick({ k: 'give', rows: [x] })}><Icon k="user" size={13} /> {t('Give to…')}</button>}
            </div>
          )}
        </div>
        <span className="chev">›</span>
      </li>
    );
  };
  return (<>
    {picked.length > 0 && (
      <div className="tk-bulk">
        <b>{picked.length} selected</b>
        {picked.some(isActive) && <button className="btn sm" onClick={() => setQuick({ k: 'give', rows: picked.filter(isActive) })}>Give to…</button>}
        {picked.some(isActive) && <button className="btn sm" onClick={() => setQuick({ k: 'move', rows: picked.filter(isActive) })}>Move date…</button>}
        <button className="btn sm" onClick={() => setQuick({ k: 'close', rows: picked })}>Close {picked.length > 1 ? 'all' : ''}</button>
        <button className="btn ghost sm" onClick={() => setSel(new Set())}>Clear</button>
      </div>
    )}
    {grouped ? GROUPS.map(([k, label, f]) => {
      const g = rows.filter((x) => f(x) && !(k !== 'late' && isLate(x)));
      if (!g.length) return null;
      return <div key={k} className={'tk-group tk-g-' + k}><div className="tk-gh">{label} <span>{g.length}</span></div><ul className="task-list ticket-list">{g.map(item)}</ul></div>;
    }) : <ul className="task-list ticket-list">{rows.map(item)}</ul>}
    {cur && <TicketView x={cur} user={user} canAct={act1(cur)} onClose={() => setView(null)} />}
    {quick && quick.k === 'close' && <CloseTickets rows={quick.rows} onClose={(done) => { setQuick(null); if (done) setSel(new Set()); }} />}
    {quick && quick.k !== 'close' && <QuickChange k={quick.k} rows={quick.rows} staff={staff} onClose={(done) => { setQuick(null); if (done) setSel(new Set()); }} />}
  </>);
}

/* Move the date or give the work to someone else — one ticket or many */
function QuickChange({ k, rows, staff, onClose }) {
  const [due, setDue] = useState(rows.length === 1 && rows[0].due >= today() ? addDays(rows[0].due, 1) : today());
  const [sid, setSid] = useState('');
  const people = staff.filter((s) => s.active !== false);
  const save = () => act(async () => {
    if (k === 'move') {
      for (const x of rows) await updateDoc('tasks', x.id, { due, history: [...(x.history || []), step(`Date moved${x.due ? ' from ' + fmtDate(x.due) : ''} to ${fmtDate(due)}`)] }, x.number || x.title);
    } else {
      const s = people.find((y) => y.id === sid);
      if (!s) throw new Error('Choose who should do it');
      for (const x of rows) await updateDoc('tasks', x.id, { assigneeStaffId: s.id, assigneeName: s.name, assigneeUid: null, status: x.status === 'In progress' ? 'Open' : x.status, history: [...(x.history || []), step(`Given to ${s.name}${x.assigneeName ? ' (was ' + x.assigneeName + ')' : ''}`)] }, x.number || x.title);
    }
  }, k === 'move' ? `Moved to ${fmtDate(due)}` : 'Given').then(() => onClose(true));
  const title = rows.length === 1 ? (rows[0].number || rows[0].title) : `${rows.length} tickets`;
  return (
    <Modal title={(k === 'move' ? 'Move date — ' : 'Give to someone else — ') + title} onClose={() => onClose(false)} footer={<><button className="btn ghost" onClick={() => onClose(false)}>Cancel</button><button className="btn" onClick={save}>{k === 'move' ? 'Move' : 'Give'}</button></>}>
      {k === 'move' ? (<>
        <div className="chips">{[[today(), 'Today'], [addDays(today(), 1), 'Tomorrow'], [addDays(today(), 2), 'In 2 days'], [addDays(today(), 7), 'Next week']].map(([d, n]) => <button key={d} className={'chip' + (due === d ? ' on' : '')} onClick={() => setDue(d)}>{n}</button>)}</div>
        <Field label="New due date"><input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
      </>) : (
        <Field label="Give to"><Select options={people.map((s) => ({ value: s.id, label: `${s.name}${s.designation || s.department ? ' · ' + (s.designation || s.department) : ''}` }))} value={sid} onChange={(e) => setSid(e.target.value)} /></Field>
      )}
      <p className="muted small">The change is written in each ticket’s history.</p>
    </Modal>
  );
}

/* One ticket: details, what happened, and the next action for whoever is looking */
export function TicketView({ x, user, onClose, onEdit, canAct }) {
  const [doing, setDoing] = useState(null); // complete | reopen | report
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const assignee = mine(x, user);
  const manage = canManage(x, user) || !!canAct;
  const start = async () => {
    setBusy(true);
    const loc = await here();
    await act(() => updateDoc('tasks', x.id, { status: 'In progress', startedAt: Date.now(), ...(loc ? { startLoc: loc } : {}), history: [...(x.history || []), step(loc ? 'Started the work (location saved)' : 'Started the work (no location)')] }, x.number || x.title), t('Started'));
    setBusy(false);
  };
  const closeT = () => act(async () => { await updateDoc('tasks', x.id, { status: 'Closed', closedAt: Date.now(), closedBy: me()?.name || '', history: [...(x.history || []), step('Checked and closed')] }, x.number || x.title); await resolveComplaint(x, x.report); }, 'Ticket closed').then(onClose);
  const cancel = () => act(() => updateDoc('tasks', x.id, { status: 'Closed', cancelled: true, closedAt: Date.now(), closedBy: me()?.name || '', history: [...(x.history || []), step('Cancelled')] }, x.number || x.title), 'Ticket cancelled').then(onClose);
  if (doing === 'complete') return <CompleteTicket x={x} user={user} onClose={() => setDoing(null)} onDone={onClose} />;
  if (doing === 'closeDone') return <CloseTickets rows={[x]} onClose={(done) => (done ? onClose() : setDoing(null))} />;
  if (doing === 'reopen') return <ReopenTicket x={x} onClose={() => setDoing(null)} onDone={onClose} />;
  if (doing === 'report') return <TicketReport x={x} onClose={() => setDoing(null)} />;
  if (doing === 'invoice') return <TicketInvoice x={x} onClose={() => setDoing(null)} />;
  const phone = x.phone;
  const hasReport = ['Done', 'Closed'].includes(x.status) && x.report && !x.cancelled;
  return (
    <Modal title={<>{x.number || 'Task'} <Badge tone={x.cancelled ? 'grey' : TONE[x.status || 'Open']}>{t(statusLabel(x))}</Badge></>} onClose={onClose} footer={<>
      {manage && isActive(x) && <button className="btn ghost danger" onClick={cancel}>{t('Cancel ticket')}</button>}
      {manage && isActive(x) && onEdit && <button className="btn ghost" onClick={() => onEdit(x)}>Edit</button>}
      {hasReport && <button className="btn ghost" onClick={() => setDoing('report')}><WaIcon /> {t('Send report')}</button>}
      {hasReport && !x.invoiceId && (x.chargeable || x.parts?.length > 0) && isOfficeU(user) && hasAny(user, 'accounts', 'service') && <button className="btn ghost" onClick={() => setDoing('invoice')}>{t('Make invoice')}</button>}
      <span className="spacer" />
      {assignee && (x.status || 'Open') === 'Open' && <button className="btn ghost" disabled={busy} onClick={start}>{busy ? t('Getting your location…') : t('Start work')}</button>}
      {manage && !assignee && isActive(x) && <button className="btn" onClick={() => setDoing('closeDone')}>{t('Close — work done')}</button>}
      {assignee && isActive(x) && <button className="btn" onClick={() => setDoing('complete')}>{t('Complete & report')}</button>}
      {manage && x.status === 'Done' && <><button className="btn ghost" onClick={() => setDoing('reopen')}>{t('Send back')}</button><button className="btn" onClick={closeT}>Close ticket</button></>}
      {manage && x.status === 'Closed' && !x.cancelled && <button className="btn ghost" onClick={() => setDoing('reopen')}>Reopen</button>}
      {!assignee && !manage && <button className="btn ghost" onClick={onClose}>{t('Close')}</button>}
    </>}>
      {x.type && x.type !== 'General' && <div className="tk-type big">{x.type}</div>}
      <h3 className="tk-title">{x.title}</h3>
      {x.notes && <p className="pre">{x.notes}</p>}
      {!x.clientName && !x.address && manage && isActive(x) && onEdit && <Note tone="amber">{t('No client or address on this ticket.')} <button className="link" onClick={() => onEdit(x)}>{t('Add them')}</button></Note>}
      {x.reopenNote && isActive(x) && <Note tone="amber"><b>{t('Sent back')}:</b> {x.reopenNote}</Note>}
      <dl className="dl">
        {x.clientName && <><dt>{t('Client')}</dt><dd><b>{x.clientName}</b>{x.projectId && <> · <a href={'#/orders/' + x.projectId}>{t('open client tab')}</a></>}{x.complaintId && <> · <a href={'#/service/complaints/' + x.complaintId}>{t('complaint')}</a></>}</dd></>}
        {x.address && <><dt>{t('Address')}</dt><dd>{x.address} · <a href={mapsLink(x.address)} target="_blank" rel="noreferrer"><Icon k="compass" size={13} /> {t('Navigate')}</a></dd></>}
        {phone && <><dt>{t('Phone')}</dt><dd><a href={'tel:' + phone}><Icon k="phone" size={13} /> {phone}</a></dd></>}
        <dt>{t('Assigned to')}</dt><dd>{x.assigneeName}</dd>
        <dt>{t('Given by')}</dt><dd>{x.byName || '—'}{x.createdAt ? ' · ' + fmtDateTime(x.createdAt) : ''}</dd>
        {x.due && <><dt>{t('Due')}</dt><dd className={isLate(x) ? 'danger-text' : ''}>{fmtDate(x.due)}{x.time ? ' · ' + x.time : ''}{x.hours ? ` (${x.hours} h)` : ''}</dd></>}
        {x.startedAt && <><dt>{t('Started')}</dt><dd>{fmtDateTime(x.startedAt)}{x.startLoc && <> · <a href={mapUrl(x.startLoc)} target="_blank" rel="noreferrer"><Icon k="pin" size={13} /> {t('where')}</a></>}</dd></>}
        {x.doneAt && <><dt>{t('Finished')}</dt><dd>{fmtDateTime(x.doneAt)}{x.doneLoc && <> · <a href={mapUrl(x.doneLoc)} target="_blank" rel="noreferrer"><Icon k="pin" size={13} /> {t('where')}</a></>}{x.startedAt && <> · <b>{mins(x.startedAt, x.doneAt)}</b> {t('on the job')}</>}</dd></>}
      </dl>
      {x.checklist?.length > 0 && (
        <ul className="tk-check">{x.checklist.map((c, i) => <li key={i} className={c.done ? 'ok' : ''}><span>{c.done ? '✓' : '○'}</span>{c.t}</li>)}</ul>
      )}
      {x.report && (
        <div className="tk-done">
          <b>{t('Work report')}</b> <span className="muted small">— {x.doneBy}{x.doneAt ? ', ' + fmtDateTime(x.doneAt) : ''}</span>
          <p className="pre">{x.report}</p>
          {x.photos?.length > 0 && <div className="tk-photos">{x.photos.map((src, i) => <button key={i} type="button" className="tk-ph-btn" onClick={() => setPhoto(i)} aria-label={"Open photo " + (i + 1)}><img src={src} alt="" /></button>)}</div>}
          {x.parts?.length > 0 && <div className="small mt"><b>{t('Parts used')}:</b> {x.parts.map((p) => `${p.name}${p.qty > 1 ? ' × ' + p.qty : ''}`).join(', ')}</div>}
          {x.chargeable && <div className="small"><Badge tone={x.invoiceId ? 'green' : 'amber'}>{x.invoiceId ? t('Invoiced') + ' ' + (x.invoiceNo || '') : t('Chargeable — to invoice')}</Badge></div>}
          {x.signature && <div className="tk-sign"><img src={x.signature} alt="Client signature" /><span className="muted small">{t('Signed by')} {x.signedBy || t('client')}</span></div>}
          {x.noSignReason && <p className="muted small">{t('No signature')}: {x.noSignReason}</p>}
        </div>
      )}
      {photo !== null && <PhotoViewer photos={x.photos} start={photo} caption={(x.number || 'Ticket') + ' ' + (x.clientName || '')} onClose={() => setPhoto(null)} />}
      {x.history?.length > 0 && (
        <ul className="tk-hist">{[...x.history].reverse().map((h, i) => <li key={i}><span className="muted small">{fmtDateTime(h.at)} · {h.by}</span><div>{h.text}</div></li>)}</ul>
      )}
    </Modal>
  );
}

function CompleteTicket({ x, user, onClose, onDone }) {
  const [report, setReport] = useState('');
  const [photos, setPhotos] = useState([]);
  const [list, setList] = useState(() => (x.checklist || []).map((c) => ({ ...c })));
  const [sign, setSign] = useState(null);
  const [signing, setSigning] = useState(false);
  const [signedBy, setSignedBy] = useState('');
  const [noSign, setNoSign] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState(null);
  const [parts, setParts] = useState([]);
  const [chargeable, setChargeable] = useState(false);
  const service = ['Service visit', 'Breakdown attend'].includes(x.type) || !!x.complaintId || !!x.liftId || !!x.amcId;
  const add = async (e) => {
    const files = [...(e.target.files || [])].slice(0, 3 - photos.length); e.target.value = '';
    try { const out = []; for (const f of files) out.push(await compressImage(f, 900, 0.55)); setPhotos((p) => [...p, ...out].slice(0, 3)); } catch { act(async () => { throw new Error(t('Could not read the photo')); }); }
  };
  const save = async () => {
    if (report.trim().length < 5) return act(async () => { throw new Error(t('Write what was done before completing')); });
    const left = list.filter((c) => !c.done);
    if (left.length && !/not|pending|nahi|baki|बाकी|नहीं/i.test(report)) return act(async () => { throw new Error(t('Tick every step, or write in the report why a step was not done')); });
    if (x.needPhoto && !photos.length) return act(async () => { throw new Error(t('Add at least one photo of the work')); });
    if (x.needSign && !sign && noSign.trim().length < 3) return act(async () => { throw new Error(t('Take the client’s signature, or write why it could not be taken')); });
    setBusy(true);
    const loc = await here();
    // the ticket closes when the work is reported, unless the person who gave it wants to read the report first
    const check = x.needCheck && x.byUid !== user?.id;
    await act(() => updateDoc('tasks', x.id, {
      status: check ? 'Done' : 'Closed', ...(check ? {} : { closedAt: Date.now(), closedBy: me()?.name || '' }), report: report.trim(), photos, checklist: list, doneAt: Date.now(), doneBy: me()?.name || '', ...(loc ? { doneLoc: loc } : {}),
      ...(sign ? { signature: sign, signedBy: signedBy.trim() } : {}),
      ...(parts.some((p) => p.name.trim()) ? { parts: parts.filter((p) => p.name.trim()).map((p) => ({ name: p.name.trim(), qty: Number(p.qty) || 1 })) } : {}), ...(chargeable ? { chargeable: true } : {}), ...(!sign && noSign.trim() ? { noSignReason: noSign.trim() } : {}),
      history: [...(x.history || []), step('Completed: ' + report.trim()), ...(check ? [] : [step('Closed')])],
    }, x.number || x.title).then(() => (check || !isOfficeU(user) ? null : resolveComplaint(x, report.trim()))), check ? t('Completed — sent to') + ' ' + (x.byName || '') + ' ' + t('to check') : t('Completed and closed')).then(onDone).catch(() => {});
    setBusy(false);
  };
  if (signing) return (
    <Modal title={t('Client signature')} onClose={() => setSigning(false)}>
      <Field label={t('Name of the person signing')}><input value={signedBy} onChange={(e) => setSignedBy(e.target.value)} placeholder={t('Client or their representative')} /></Field>
      <SignaturePad onSave={(img) => { setSign(img); setSigning(false); }} onCancel={() => setSigning(false)} />
    </Modal>
  );
  return (
    <Modal title={(x.number || '') + ' — ' + t('Complete & report')} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>{t('Back')}</button><button className="btn" disabled={busy} onClick={save}>{busy ? t('Saving…') : t('Complete')}</button></>}>
      <p className="muted small">{x.title}{x.clientName ? ' · ' + x.clientName : ''}</p>
      {list.length > 0 && (
        <div className="tk-steps">
          <span className="field-label">{t('Steps')} ({list.filter((c) => c.done).length}/{list.length})</span>
          {list.map((c, i) => <label key={i} className="check"><input type="checkbox" checked={!!c.done} onChange={(e) => setList((l) => l.map((y, j) => (j === i ? { ...y, done: e.target.checked } : y)))} /> {c.t}</label>)}
        </div>
      )}
      <Field label={t('What was done? *')} hint={t('What you found, what you did, anything still pending — the person who gave the work reads this')}>
        <textarea rows={4} value={report} onChange={(e) => setReport(e.target.value)} placeholder={t('Work done and findings')} />
      </Field>
      <div className="row gap wrap mt">
        {photos.map((src, i) => <span key={i} className="tk-ph"><img src={src} alt="" onClick={() => setView(i)} /><button className="icon-btn" onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))} aria-label="Remove">✕</button></span>)}
        {photos.length < 3 && <label className="btn ghost sm file-pick"><Icon k="camera" /> {t('Add photo')}{x.needPhoto ? ' *' : ''}<input type="file" accept="image/*" multiple hidden onChange={add} /></label>}
      </div>
      {service && (
        <div className="tk-parts mt">
          <span className="field-label">{t('Parts used / replaced')}</span>
          {parts.map((p, i) => (
            <div key={i} className="co-line">
              <input value={p.name} onChange={(e) => setParts((l) => l.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} placeholder={t('Part name, e.g. door roller')} />
              <input className="r" type="number" inputMode="numeric" value={p.qty} onChange={(e) => setParts((l) => l.map((y, j) => (j === i ? { ...y, qty: e.target.value } : y)))} placeholder={t('Qty')} />
              <button className="icon-btn" aria-label="Remove" onClick={() => setParts((l) => l.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          <button className="link small" onClick={() => setParts((l) => [...l, { name: '', qty: 1 }])}>+ {t('Add part')}</button>
          <label className="check"><input type="checkbox" checked={chargeable} onChange={(e) => setChargeable(e.target.checked)} /> {t('Client has to pay for this visit / parts (not under AMC)')}</label>
        </div>
      )}
      <div className="tk-signbox mt">
        {sign ? <div className="tk-sign"><img src={sign} alt="" /><span className="muted small">{signedBy || t('client')}</span><button className="link small" onClick={() => setSign(null)}>{t('Remove')}</button></div>
          : <button className="btn ghost sm" onClick={() => setSigning(true)}><Icon k="pen" /> {t('Take signature')}{x.needSign ? ' *' : ''}</button>}
        {x.needSign && !sign && <Field label={t('Signature not possible? Why')}><input value={noSign} onChange={(e) => setNoSign(e.target.value)} placeholder={t('e.g. client not at site')} /></Field>}
      </div>
      <p className="muted small">{t('Your location is saved when you complete.')}</p>
      {view !== null && <PhotoViewer photos={photos} start={view} onClose={() => setView(null)} />}
    </Modal>
  );
}

function ReopenTicket({ x, onClose, onDone }) {
  const [note, setNote] = useState('');
  const save = () => {
    if (!note.trim()) return act(async () => { throw new Error('Say what still needs to be done'); });
    return act(() => updateDoc('tasks', x.id, { status: 'Open', reopenNote: note.trim(), history: [...(x.history || []), step('Sent back: ' + note.trim())] }, x.number || x.title), `Sent back to ${x.assigneeName}`).then(onDone);
  };
  return (
    <Modal title={'Send back ' + (x.number || '')} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Back</button><button className="btn" onClick={save}>Send back</button></>}>
      <Field label="What still needs to be done? *"><textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} autoFocus placeholder="Tell them what is missing" /></Field>
    </Modal>
  );
}

/* Chargeable visit / parts → a GST invoice; the ticket remembers it so it isn't billed twice */
function TicketInvoice({ x, onClose }) {
  const company = useSettings();
  const amcs = useCol('amcs', [['clientId', '==', x.clientId || '_']], !!x.clientId);
  const comp = amcs.find((a) => a.status === 'Active' && a.end >= today() && /^Comprehensive/.test(a.type || ''));
  const items = [
    ...(x.chargeable ? [{ desc: `Service visit charges — ${x.number}${x.title ? ': ' + x.title : ''}`, hsn: company.sacService || '', qty: 1, rate: num(company.visitCharge) }] : []),
    ...(x.parts || []).map((p) => ({ desc: p.name, hsn: company.hsnSupply || '', qty: p.qty || 1, rate: 0 })),
  ];
  return (<>
    {comp && <div className="floating-note"><Note tone="amber">{x.clientName} has a comprehensive AMC ({comp.number}) — parts may be covered. Check before billing.</Note></div>}
    <InvoiceForm initial={{ clientId: x.clientId || '', projectId: x.projectId || '', items, terms: `Against ticket ${x.number}`, ticketId: x.id }} onClose={onClose}
      onSaved={(id, data) => updateDoc('tasks', x.id, { invoiceId: id, invoiceNo: data.number || '', history: [...(x.history || []), step('Invoice made: ' + (data.number || ''))] }, x.number)} />
  </>);
}

/* Work report as a PDF, to send to the client on WhatsApp */
function TicketReport({ x, onClose }) {
  const company = useSettings();
  return (
    <PrintFrame title={'Work report ' + (x.number || '')} fileName={'Work report ' + (x.number || x.title)} onClose={onClose}
      whatsapp={{ phone: x.phone, text: `Dear ${x.clientName || 'Sir/Madam'}, please find attached the work report for "${x.title}" done on ${fmtDate(x.doneAt)}. — ${company.name || 'Dee Cee Elevators'}` }}>
      <div className="print-area hp-doc tk-print">
        <Letterhead company={company} title="WORK REPORT" no={x.number || '—'} date={x.doneAt ? new Date(x.doneAt).toISOString().slice(0, 10) : today()} />
        <div className="pd-to"><div className="pd-small muted">Client</div><b>{x.clientName || '—'}</b>{x.address && <div className="pd-small pre">{x.address}</div>}{x.phone && <div className="pd-small">Mob: {x.phone}</div>}</div>
        <table className="pd-table"><tbody>
          <tr><td style={{ width: '30%' }}>Work</td><td><b>{x.title}</b>{x.type && x.type !== 'General' && x.type !== x.title ? ' (' + x.type + ')' : ''}</td></tr>
          <tr><td>Done by</td><td>{x.doneBy || x.assigneeName}</td></tr>
          {x.startedAt ? <tr><td>Time on site</td><td>{fmtDateTime(x.startedAt)} to {fmtDateTime(x.doneAt)} ({mins(x.startedAt, x.doneAt)})</td></tr>
            : x.doneAt ? <tr><td>Completed</td><td>{fmtDateTime(x.doneAt)}</td></tr> : null}
        </tbody></table>
        {x.checklist?.length > 0 && <><p className="hp-h">Checks done</p><ul className="hp-list">{x.checklist.map((c, i) => <li key={i}>{c.done ? '✓' : '✗'} {c.t}</li>)}</ul></>}
        <p className="hp-h">Work done and findings</p>
        <p className="hp-p pre">{x.report}</p>
        {x.parts?.length > 0 && <><p className="hp-h">Parts used / replaced</p><ul className="hp-list">{x.parts.map((p, i) => <li key={i}>{p.name}{p.qty > 1 ? ' × ' + p.qty : ''}</li>)}</ul></>}
        {x.photos?.length > 0 && <div className="tk-photos print">{x.photos.map((src, i) => <img key={i} src={src} alt="" />)}</div>}
        <div className="tk-print-sign">
          {x.signature ? <><img src={x.signature} alt="" /><div className="pd-small">Client signature{x.signedBy ? ' — ' + x.signedBy : ''}</div></> : x.noSignReason ? <div className="pd-small">Not signed: {x.noSignReason}</div> : null}
        </div>
      </div>
    </PrintFrame>
  );
}

/* New ticket / edit: type, client, address, phone, the work, who does it, repeat */
export function TaskForm({ initial = {}, user, project, onClose }) {
  const company = useSettings();
  const types = ticketTypesOf(company);
  const staff = useCol('staff').filter((s) => s.active !== false);
  const clients = useCol('clients');
  const fromProject = project && !initial.id ? {
    projectId: project.id, projectLabel: `${project.clientName} · ${project.code || project.quoteNo}`, clientId: project.clientId, clientName: project.clientName,
    address: addrLine(project.siteAddress, project.siteCity), phone: project.contactPhone || '',
  } : {};
  const { f, bind, setF } = useForm({ type: 'General', title: '', notes: '', clientName: '', address: '', phone: '', assigneeStaffId: '', due: addDays(today(), 1), priority: 'Normal', repeat: '', ...initial, ...fromProject,
    steps: (initial.checklist || []).map((c) => c.t).join('\n') || (initial.id ? '' : (types.find((y) => y.name === (initial.type || 'General'))?.steps || []).join('\n')),
    needPhoto: initial.needPhoto ?? !!types.find((y) => y.name === initial.type)?.photo, needSign: initial.needSign ?? !!types.find((y) => y.name === initial.type)?.sign });
  const pickType = (name) => {
    const y = types.find((z) => z.name === name);
    setF((s) => ({ ...s, type: name, steps: (y?.steps || []).join('\n'), needPhoto: !!y?.photo, needSign: !!y?.sign, title: !s.title || types.some((z) => z.name === s.title) ? (y && y.name !== 'General' ? y.name : '') : s.title }));
  };
  const pickClient = (name) => {
    const c = clients.find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
    setF((s) => ({ ...s, clientName: name, ...(c ? { clientId: c.id, address: s.address || addrLine(c.address, c.city), phone: s.phone || c.phone || '' } : { clientId: null }) }));
  };
  const save = async () => {
    if (!f.title.trim()) return act(async () => { throw new Error('Write the task'); });
    const s = staff.find((x) => x.id === f.assigneeStaffId);
    if (!s) return act(async () => { throw new Error('Choose who should do it'); });
    const { id, createdAt, createdBy, createdByName, updatedAt, updatedBy, steps, repeat, ...data } = f;
    const old = new Map((f.checklist || []).map((c) => [c.t, c.done]));
    Object.assign(data, {
      time: f.time || '', hours: num(f.hours) || '', title: f.title.trim(), clientName: (f.clientName || '').trim(), address: (f.address || '').trim(), phone: (f.phone || '').trim(), assigneeName: s.name,
      checklist: String(steps || '').split('\n').map((x) => x.trim()).filter(Boolean).map((t2) => ({ t: t2, done: !!old.get(t2) })), needPhoto: !!f.needPhoto, needSign: !!f.needSign, needCheck: !!f.needCheck,
    });
    if (id) {
      await act(() => updateDoc('tasks', id, { ...data, history: [...(f.history || []), step(f.assigneeStaffId !== initial.assigneeStaffId ? 'Given to ' + s.name : 'Details changed')] }, data.number || data.title), 'Ticket updated');
    } else {
      await act(async () => {
        let repeatId = null;
        if (repeat) {
          const { history, number, status, ...tpl } = data;
          repeatId = await addDoc('taskRepeats', { ...tpl, every: repeat, startDate: f.due || today(), lastDate: f.due || today(), active: true, byUid: user.id, byName: user.name || '' }, data.title);
        }
        await createTicket({ ...data, ...(repeatId ? { repeatId } : {}) }, user);
      }, `Ticket given to ${s.name}${repeat ? ' — repeats ' + REPEATS[repeat].toLowerCase() : ''}`);
    }
    onClose();
  };
  const y = types.find((z) => z.name === f.type);
  const openTk = useCol('tasks', [['status', 'in', ACTIVE_T]]);
  // the person's day: leave, holiday, other work at the same time
  const lvs = useCol('leaves', [['status', '==', 'Approved'], ['staffId', '==', f.assigneeStaffId || '_']], !!f.assigneeStaffId);
  const onLeave = f.due && lvs.find((l) => l.from <= f.due && l.to >= f.due);
  const holName = f.due && holidaysOf(company)[f.due];
  const sameDay = f.assigneeStaffId && f.due ? openTk.filter((x) => x.id !== f.id && !x.cancelled && x.assigneeStaffId === f.assigneeStaffId && x.due === f.due) : [];
  const tm = (v) => { const m = /^(\d{1,2}):(\d{2})/.exec(v || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const clash = tm(f.time) !== null && sameDay.find((x) => tm(x.time) !== null && tm(x.time) < tm(f.time) + Math.round((num(f.hours) || 1) * 60) && tm(f.time) < tm(x.time) + Math.round((num(x.hours) || 1) * 60));
  const cn = (f.clientName || '').trim().toLowerCase();
  const dupes = cn.length > 2 ? openTk.filter((x) => x.id !== f.id && !x.cancelled && ((f.clientId && x.clientId === f.clientId) || (x.clientName || '').trim().toLowerCase() === cn)) : [];
  return (
    <Modal title={f.id ? 'Edit ticket ' + (f.number || '') : 'New ticket'} onClose={onClose} footer={<><span className="spacer" /><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>{f.id ? 'Save' : 'Create ticket'}</button></>}>
      <div className="tk-types">{types.map((z) => <button key={z.name} type="button" className={'chip' + (f.type === z.name ? ' on' : '')} onClick={() => pickType(z.name)}>{z.name}</button>)}</div>
      <div className="form-grid">
        <Field label="Client name">
          <input value={f.clientName || ''} onChange={(e) => pickClient(e.target.value)} list="tk-clients" placeholder="Pick a client or type a name" readOnly={!!fromProject.projectId} />
          <datalist id="tk-clients">{clients.slice(0, 500).map((c) => <option key={c.id} value={c.name} />)}</datalist>
        </Field>
        <Field label="Phone"><input {...bind('phone')} inputMode="tel" placeholder="Number to call at the site" /></Field>
        <Field label="Address" span={2}><input {...bind('address')} placeholder="Where the work is" /></Field>
        <Field label="Task *" span={2}><input {...bind('title')} placeholder="What needs to be done" /></Field>
        <Field label="Details" span={2}><textarea rows={2} {...bind('notes')} placeholder="Anything the worker should know (optional)" /></Field>
        <Field label="Assign to *"><Select options={staff.map((s) => ({ value: s.id, label: `${s.name}${s.designation || s.department ? ' · ' + (s.designation || s.department) : ''}` }))} {...bind('assigneeStaffId')} /></Field>
        <Field label="Due"><input type="date" {...bind('due')} /></Field>
        <Field label="Time (optional)"><input type="time" {...bind('time')} /></Field>
        <Field label="How long (hours)"><input type="number" step="0.5" min="0" {...bind('hours')} placeholder="e.g. 2" /></Field>
        <Field label="Priority"><Select options={['Normal', 'High']} placeholder={false} {...bind('priority')} /></Field>
        {!f.id && <Field label="Repeat"><Select options={Object.entries(REPEATS).map(([value, label]) => ({ value, label }))} placeholder={false} {...bind('repeat')} /></Field>}
        <Field label="Steps to tick (one per line)" span={2} hint={y && y.name !== 'General' ? `From the “${y.name}” type — change for this ticket if needed` : 'Optional'}><textarea rows={3} {...bind('steps')} placeholder="Each step the worker must tick, on its own line" /></Field>
      </div>
      <div className="row gap wrap">
        <label className="check"><input type="checkbox" checked={!!f.needPhoto} onChange={(e) => setF((s) => ({ ...s, needPhoto: e.target.checked }))} /> Photo required to complete</label>
        <label className="check"><input type="checkbox" checked={!!f.needSign} onChange={(e) => setF((s) => ({ ...s, needSign: e.target.checked }))} /> Client signature required</label>
        <label className="check"><input type="checkbox" checked={!!f.needCheck} onChange={(e) => setF((s) => ({ ...s, needCheck: e.target.checked }))} /> I will check the report before it closes</label>
      </div>
      {onLeave && <Note tone="red"><b>{onLeave.staffName || 'This person'} is on leave</b> on {fmtDate(f.due)}. Give it to someone else or change the date.</Note>}
      {holName && <Note tone="amber">{fmtDate(f.due)} is a holiday: {holName}.</Note>}
      {clash && <Note tone="red"><b>Time clash:</b> {clash.number} {clash.title} is at {clash.time}{clash.hours ? ` for ${clash.hours} h` : ''} the same day.</Note>}
      {!clash && sameDay.length >= dayLimitOf(company) && <Note tone="amber">{sameDay.length} other tickets already on that day for this person.</Note>}
      {dupes.length > 0 && <Note tone="amber"><b>This client already has {dupes.length === 1 ? 'an open ticket' : dupes.length + ' open tickets'}:</b> {dupes.map((x) => `${x.number || ''} ${x.title} (${x.assigneeName}${x.due ? ', ' + fmtDate(x.due) : ''})`).join('; ')}. Check it isn’t the same work before sending someone again.</Note>}
      {!staff.length && <p className="muted small">Add people in Staff & Teams first.</p>}
    </Modal>
  );
}

/* Close one or more tickets as done — by the person who gave them, a team lead or Admin.
   Done tickets waiting for a check close with their report; open ones close with this note as the report. */
function CloseTickets({ rows, onClose }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const open = rows.filter(isActive);
  const save = async () => {
    if (open.length && note.trim().length < 3) return act(async () => { throw new Error(t('Write what was done')); });
    setBusy(true);
    await act(async () => {
      for (const x of rows) {
        const wasOpen = isActive(x);
        const report = wasOpen ? note.trim() : x.report;
        await updateDoc('tasks', x.id, {
          status: 'Closed', closedAt: Date.now(), closedBy: me()?.name || '',
          ...(wasOpen ? { report, doneAt: Date.now(), doneBy: me()?.name || '' } : {}),
          history: [...(x.history || []), step(wasOpen ? 'Closed — work done: ' + report : 'Checked and closed')],
        }, x.number || x.title);
        await resolveComplaint(x, report);
      }
    }, rows.length > 1 ? `${rows.length} tickets closed` : 'Ticket closed').then(() => onClose(true)).catch(() => setBusy(false));
  };
  return (
    <Modal title={rows.length > 1 ? `Close ${rows.length} tickets` : 'Close ' + (rows[0].number || 'ticket')} onClose={() => onClose(false)} footer={<><button className="btn ghost" onClick={() => onClose(false)}>{t('Back')}</button><button className="btn" disabled={busy} onClick={save}>{busy ? t('Saving…') : rows.length > 1 ? 'Close all' : 'Close ticket'}</button></>}>
      {rows.length > 1 && <p className="small">{rows.map((x) => x.number || x.title).join(', ')}</p>}
      {open.length > 0 ? (
        <Field label={t('What was done? *')} hint={open.length < rows.length ? 'Saved as the report on the tickets that had none. Tickets already reported keep their own report.' : 'Saved as the report on the ticket.'}>
          <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} autoFocus placeholder={t('e.g. done on the phone with the client')} />
        </Field>
      ) : <p className="muted small">{rows.length > 1 ? 'Each ticket keeps its work report.' : 'The work report stays on the ticket.'}</p>}
    </Modal>
  );
}

// a ticket made from a complaint closes the complaint too, when it is still open
async function resolveComplaint(x, text) {
  if (!x.complaintId) return;
  try {
    const c = await getOne('complaints', x.complaintId);
    if (!c || ['Resolved', 'Closed'].includes(c.status)) return;
    await updateDoc('complaints', x.complaintId, { status: 'Resolved', resolution: c.resolution || text || 'Closed with ticket ' + (x.number || ''), resolvedAt: Date.now() }, c.number);
  } catch { /* the ticket is closed; the complaint can still be resolved on its own page */ }
}

// when a complaint is resolved or closed, its open tickets close too
export async function closeTicketsOf(field, id, why) {
  const rows = (await queryOnce('tasks', [[field, '==', id]])).filter((x) => x.status !== 'Closed');
  for (const x of rows) {
    await updateDoc('tasks', x.id, { status: 'Closed', closedAt: Date.now(), closedBy: me()?.name || '', ...(isActive(x) ? { report: x.report || why, doneAt: Date.now(), doneBy: me()?.name || '' } : {}), history: [...(x.history || []), step('Closed — ' + why)] }, x.number || x.title);
  }
  return rows.length;
}

// make a ticket with the next TKT number (also used by repeating tickets and complaints)
export async function createTicket(data, user, id) {
  const number = await nextNumber('TKT');
  const doc = { ...data, number, status: 'Open', byUid: data.byUid || user.id, byName: data.byName || user.name || '', history: [step('Ticket created for ' + data.assigneeName)] };
  if (id) { await setDoc('tasks', id, doc); return id; }
  return addDoc('tasks', doc, number);
}

/* Repeating tickets: the templates */
function RepeatList({ rows }) {
  if (!rows.length) return <Card><Empty icon="calendar" title="No repeating tickets">Make one with “+ New ticket” and choose Repeat — e.g. a weekly site visit or monthly AMC check. A new ticket is made by itself on each date.</Empty></Card>;
  return (
    <Card pad={false}>
      <ul className="list rep-list">{rows.map((r) => (
        <li key={r.id} className={r.active === false ? 'muted' : ''}>
          <div className="grow"><b>{r.title}</b>{r.clientName && <span className="muted"> · {r.clientName}</span>}
            <div className="small">{repeatLabel(r)} · for <b>{r.assigneeName}</b> · last made {fmtDate(r.lastDate)}{r.active === false ? ' · paused' : ''}</div></div>
          <button className="btn ghost sm" onClick={() => act(() => updateDoc('taskRepeats', r.id, { active: r.active === false }, r.title), r.active === false ? 'Resumed' : 'Paused')}>{r.active === false ? 'Resume' : 'Pause'}</button>
          <button className="btn ghost sm danger" onClick={() => act(() => deleteDoc('taskRepeats', r.id, r.title), 'Stopped — no more tickets will be made')}>Stop</button>
        </li>
      ))}</ul>
    </Card>
  );
}

// Next date a repeating ticket is due after `from`
const nextRepeatDate = (r, from) => {
  const d = new Date(from + 'T00:00:00');
  if (r.every === 'daily') d.setDate(d.getDate() + 1);
  else if (r.every === 'weekly') d.setDate(d.getDate() + 7);
  else if (r.every === 'monthly' || r.every === 'months') {
    // counted from the start date, so the 31st doesn't drift to the 28th
    const step = r.every === 'months' ? Math.max(1, Number(r.months) || 1) : 1;
    for (let k = 0; k < 1000; k++) { const n = addMonths(r.startDate || from, k * step); if (n > from) return n; }
    return null;
  } else return null;
  return ymdLocal(d);
};
const ymdLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/* Runs in the office app: makes today's tickets from the repeating ones (one ticket per date, never twice) */
export function RepeatRunner({ user }) {
  const reps = useCol('taskRepeats', [['active', '==', true]], isOfficeU(user));
  const ran = React.useRef(new Set());
  React.useEffect(() => {
    const t0 = today();
    reps.forEach(async (r) => {
      let next = nextRepeatDate(r, r.lastDate || r.startDate);
      if (!next || next > t0 || ran.current.has(r.id + next)) return;
      // skip missed days — only make the ticket for the latest due date up to today
      while (true) { const n2 = nextRepeatDate(r, next); if (!n2 || n2 > t0) break; next = n2; }
      // repeats with an end (AMC visits): stop after the last date
      if (r.endDate && next > r.endDate) { ran.current.add(r.id + next); updateDoc('taskRepeats', r.id, { active: false, endedAt: Date.now() }, r.title).catch(() => {}); return; }
      ran.current.add(r.id + next);
      try {
        const id = `rep_${r.id}_${next}`;
        const exists = await getOne('tasks', id).catch(() => null);
        if (!exists) {
          const { id: _i, every, months, startDate, endDate, lastDate, active, createdAt, createdBy, createdByName, updatedAt, updatedBy, ...tpl } = r;
          await createTicket({ ...tpl, due: next, repeatId: r.id, checklist: (r.checklist || []).map((c) => ({ t: c.t, done: false })) }, user, id);
        }
        await updateDoc('taskRepeats', r.id, { lastDate: next }, r.title);
      } catch { /* try again next time */ }
    });
  }, [reps]);
  return null;
}

/* Old tasks (from before tickets) get a TKT number — runs once in the owner's app */
export function TicketNumberSync({ user }) {
  const admin = isAdminU(user);
  const tasks = useOnceADay('tktno', 'tasks', [], admin);
  const done = React.useRef(false);
  React.useEffect(() => {
    if (!admin || done.current) return;
    const old = tasks.filter((x) => !x.number).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    if (!old.length) return;
    done.current = true;
    (async () => { for (const x of old) { try { await updateDoc('tasks', x.id, { number: await nextNumber('TKT'), status: x.status || 'Open' }, x.title); } catch { /* next time */ } } })();
  }, [tasks.length, admin]);
  return null;
}

/* Tickets made by themselves at steps of the order (Settings → Company → Automatic tickets) */
export async function autoTicket(kind, p) {
  try {
    const c = (await getOne('settings', 'company')) || {};
    const rule = {
      survey: { on: c.autoTkSurvey, title: 'Site measurement', type: 'Site measurement', due: p._date || today() },
      advance: { staffId: c.autoTkAdvance, title: 'Material for ' + p.clientName, type: 'Material pickup / delivery', due: addDays(today(), 2), notes: 'Advance received — arrange the material for this order.' },
      handover: { staffId: c.autoTkHandover, title: '30-day check after handover', type: 'Service visit', due: addDays(today(), 30), notes: 'Free check one month after handover: run the lift, check doors and noise, ask the client if all is well.' },
    }[kind];
    if (!rule) return;
    let staffId = rule.staffId;
    if (kind === 'survey') { if (!rule.on || !p._leaderId) return; staffId = p._leaderId; }
    if (!staffId) return;
    const s = await getOne('staff', staffId);
    if (!s) return;
    const types = ticketTypesOf({ ...COMPANY_DEFAULTS, ...c });
    const ty = types.find((z) => z.name === rule.type);
    const u = me() || {};
    await createTicket({
      type: rule.type, title: rule.title, notes: rule.notes || '', clientId: p.clientId || null, clientName: p.clientName || '', address: addrLine(p.siteAddress, p.siteCity), phone: p.contactPhone || '',
      projectId: p.id, assigneeStaffId: s.id, assigneeName: s.name, due: rule.due, priority: 'Normal', auto: kind,
      checklist: (ty?.steps || []).map((t2) => ({ t: t2, done: false })), needPhoto: !!ty?.photo, needSign: !!ty?.sign,
    }, u);
  } catch (e) { console.warn('auto ticket', e); }
}

export function MyTasksCard({ user }) {
  const tasks = useCol('tasks', [['status', 'in', ACTIVE_T]]);
  const rows = tasks.filter((x) => mine(x, user) && !x.cancelled).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  if (!rows.length) return null;
  return (
    <Card title={<>My tickets <Badge tone={rows.some(isLate) ? 'red' : 'blue'}>{rows.length}</Badge></>} actions={<button className="btn ghost sm" onClick={() => go('tasks')}>All tickets</button>}>
      <TaskList rows={rows.slice(0, 8)} user={user} compact />
    </Card>
  );
}
/* Technician phone app: tickets the office gave me — start, complete with a report */
export function TechTasks({ user }) {
  const tasks = useCol('tasks', [['assigneeStaffId', '==', user.staffId || '_none_'], ['status', 'in', ACTIVE_T]], !!user.staffId);
  const rows = tasks.filter((x) => !x.cancelled).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  if (!rows.length) return null;
  return (
    <section className="tech-sec">
      <h3 className="tech-sec-h">{t('My tasks')} <Badge tone={rows.some(isLate) ? 'red' : 'blue'}>{rows.length}</Badge></h3>
      <TaskList rows={rows} user={user} compact />
    </section>
  );
}
export const useTaskBadge = (user, enabled) => {
  const tasks = useCol('tasks', [['status', 'in', ACTIVE_T]], enabled);
  return tasks.filter((x) => mine(x, user) && !x.cancelled && (!x.due || x.due <= today())).length;
};

/* Tickets made from a complaint, shown on the complaint */
export function LinkedTickets({ field, id }) {
  const rows = useCol('tasks', [[field, '==', id]]);
  if (!rows.length) return null;
  return <><h4 className="section-title">Tickets</h4><TaskList rows={rows} user={me() || {}} showWho /></>;
}

/* ================= LEAVE ================= */
export const LEAVE_TYPES = ['Casual leave', 'Sick leave', 'Earned leave', 'Unpaid leave'];
const dayCount = (a, b) => Math.max(1, Math.round((new Date(b) - new Date(a)) / 86400000) + 1);

export function LeaveButton({ user, className = 'btn ghost sm' }) {
  const [open, setOpen] = useState(false);
  if (!user.staffId) return null;
  return (<>
    <button className={className} onClick={() => setOpen(true)}><Icon k="leave" /> {t('Leave')}</button>
    {open && createPortal(<div className="version-host"><MyLeave user={user} onClose={() => setOpen(false)} /></div>, document.body)}
  </>);
}

export function MyLeave({ user, onClose }) {
  const leaves = useCol('leaves', [['staffId', '==', user.staffId]]);
  const meStaff = useDoc('staff', user.staffId);
  const { f, bind } = useForm({ from: addDays(today(), 1), to: addDays(today(), 1), type: LEAVE_TYPES[0], reason: '' });
  const apply = async () => {
    if (f.to < f.from) return act(async () => { throw new Error(t('“To” date is before “From”')); });
    await act(() => addDoc('leaves', { ...f, days: dayCount(f.from, f.to), staffId: user.staffId, staffName: user.name || '', managerId: meStaff?.reportsTo || null, status: 'Pending', appliedAt: Date.now() }, 'Leave request'), t('Leave request sent'));
  };
  const list = [...leaves].sort((a, b) => (a.from < b.from ? 1 : -1));
  return (
    <Modal title={t('Apply for leave')} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>{t('Close')}</button><button className="btn" onClick={apply}>{t('Send request')}</button></>}>
      <div className="form-grid">
        <Field label={t('From')}><input type="date" {...bind('from')} /></Field>
        <Field label={t('To')}><input type="date" {...bind('to')} /></Field>
        <Field label={t('Type')}><Select options={LEAVE_TYPES} placeholder={false} {...bind('type')} /></Field>
        <Field label={t('Days')}><input readOnly value={f.to >= f.from ? dayCount(f.from, f.to) : '—'} /></Field>
        <Field label={t('Reason')} span={2}><input {...bind('reason')} /></Field>
      </div>
      {list.length > 0 && (<>
        <h4 className="section-title">{t('My leave')}</h4>
        <ul className="list">{list.slice(0, 10).map((l) => <li key={l.id}><span>{fmtDate(l.from)}{l.to !== l.from ? ' – ' + fmtDate(l.to) : ''} · {l.type} · {l.days}d{l.note ? ' · ' + l.note : ''}</span><Badge tone={l.status === 'Approved' ? 'green' : l.status === 'Rejected' ? 'red' : 'amber'}>{t(l.status)}</Badge></li>)}</ul>
      </>)}
    </Modal>
  );
}

export function LeaveRequests() {
  const leaves = useCol('leaves');
  const [note, setNote] = useState({});
  const pending = leaves.filter((l) => l.status === 'Pending').sort((a, b) => (a.from > b.from ? 1 : -1));
  const past = leaves.filter((l) => l.status !== 'Pending').sort((a, b) => (a.from < b.from ? 1 : -1)).slice(0, 40);
  const decide = (l, status) => decideLeave(l, status, note[l.id]);
  return (<>
    <Card title={<>Waiting for approval <Badge tone={pending.length ? 'amber' : 'grey'}>{pending.length}</Badge></>}>
      {pending.length === 0 ? <Empty>No pending requests</Empty> : (
        <ul className="list">{pending.map((l) => (
          <li key={l.id} className="leave-row">
            <div className="grow"><b>{l.staffName}</b> <span className="muted small">· {l.type} · {l.days} day{l.days > 1 ? 's' : ''}</span><div className="small">{fmtDate(l.from)}{l.to !== l.from ? ' – ' + fmtDate(l.to) : ''}{l.reason ? ' · ' + l.reason : ''}</div></div>
            <input className="leave-note" placeholder="Note (optional)" value={note[l.id] || ''} onChange={(e) => setNote({ ...note, [l.id]: e.target.value })} />
            <button className="btn ghost sm danger" onClick={() => decide(l, 'Rejected')}>Reject</button>
            <button className="btn sm" onClick={() => decide(l, 'Approved')}>Approve</button>
          </li>
        ))}</ul>
      )}
      <p className="muted small">Approving marks the days as Leave in attendance (Unpaid leave is marked Absent, so it is deducted on the salary slip).</p>
    </Card>
    {past.length > 0 && <Card title="Recent decisions"><ul className="list">{past.map((l) => <li key={l.id}><span>{l.staffName} · {fmtDate(l.from)}{l.to !== l.from ? ' – ' + fmtDate(l.to) : ''} · {l.type}</span><Badge tone={l.status === 'Approved' ? 'green' : 'red'}>{l.status}</Badge></li>)}</ul></Card>}
  </>);
}

/* ================= SALARY SLIPS ================= */
const daysIn = (month) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();

export function SalarySlips({ staff }) {
  const [month, setMonth] = useState(addDays(today().slice(0, 8) + '01', -1).slice(0, 7));
  const payroll = useCol('payroll');
  const att = useCol('attendance', [['date', '>=', month + '-01'], ['date', '<=', month + '-31']]);
  const slips = useCol('payslips', [['month', '==', month]]);
  const [extra, setExtra] = useState({});
  const [slip, setSlip] = useState(null);
  const dim = daysIn(month);
  const rows = staff.map((s) => {
    const pay = num(payroll.find((p) => p.id === s.id)?.salary);
    const a = att.filter((x) => x.staffId === s.id);
    const c = (k) => a.filter((x) => x.status === k).length;
    const absent = c('A') + c('H') * 0.5;
    const perDay = pay / dim;
    const ex = extra[s.id] || {};
    const saved = slips.find((x) => x.staffId === s.id);
    const deduct = Math.round(absent * perDay);
    const allowance = num(ex.allowance ?? saved?.allowance);
    const advance = num(ex.advance ?? saved?.advance);
    return { ...s, pay, P: c('P'), H: c('H'), L: c('L'), A: c('A'), absent, deduct, allowance, advance, net: Math.max(0, Math.round(pay - deduct + allowance - advance)), saved };
  }).filter((r) => r.pay > 0);
  const setEx = (id, k, v) => setExtra({ ...extra, [id]: { ...(extra[id] || {}), [k]: v } });
  const save = (r) => act(() => setDoc('payslips', `${month}_${r.id}`, { month, staffId: r.id, staffName: r.name, salary: r.pay, present: r.P, half: r.H, leave: r.L, absent: r.A, deduct: r.deduct, allowance: r.allowance, advance: r.advance, net: r.net, paidOn: today(), by: me()?.name || '' }, true, `Salary ${month} ${r.name}`), 'Marked paid');
  return (
    <Card title={<span className="row gap">Salary slips <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></span>} pad={false}>
      {rows.length === 0 ? <Empty>Enter monthly salaries in each staff record (Staff directory → open person) to make slips.</Empty> : (
        <table className="mini-table full slip-table">
          <thead><tr><th>Staff</th><th className="r">Salary</th><th className="r">P / H / L / A</th><th className="r">Deduction</th><th className="r">Allowance</th><th className="r">Advance</th><th className="r">Net pay</th><th /></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td><b>{r.name}</b><div className="muted small">{r.designation || r.department}</div></td>
              <td className="r">{inr(r.pay)}</td>
              <td className="r small">{r.P} / {r.H} / {r.L} / {r.A}</td>
              <td className="r">{r.deduct ? '− ' + inr(r.deduct) : '—'}</td>
              <td className="r"><input className="mini r" type="number" value={extra[r.id]?.allowance ?? r.saved?.allowance ?? ''} onChange={(e) => setEx(r.id, 'allowance', e.target.value)} placeholder="0" /></td>
              <td className="r"><input className="mini r" type="number" value={extra[r.id]?.advance ?? r.saved?.advance ?? ''} onChange={(e) => setEx(r.id, 'advance', e.target.value)} placeholder="0" /></td>
              <td className="r"><b>{inr(r.net)}</b></td>
              <td className="r nowrap"><button className="btn ghost sm" onClick={() => setSlip(r)}>Slip</button>{r.saved ? <Badge tone="green">Paid</Badge> : <button className="btn sm" onClick={() => save(r)}>Mark paid</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <p className="muted small" style={{ padding: '8px 16px' }}>Deduction = (absent days + ½ for half days) × salary ÷ {dim} days. Paid leave (L) is not deducted; Unpaid leave is marked Absent. Days not marked count as worked.</p>
      {slip && <SlipDoc r={slip} month={month} dim={dim} onClose={() => setSlip(null)} />}
    </Card>
  );
}

function SlipDoc({ r, month, dim, onClose }) {
  const company = useSettings();
  const label = new Date(month + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  return (
    <PrintFrame title={`Salary slip — ${r.name}`} fileName={`Salary slip ${label} ${r.name}`} onClose={onClose}
      whatsapp={{ phone: r.phone, text: `Dear ${r.name}, your salary slip for ${label} is attached. Net pay ${inr(r.net)}. — ${company.name}` }}>
      <div className="print-area">
        <div className="pd-head">
          <img src={logoUrl} alt="" className="pd-logo" />
          <div className="pd-left"><div className="pd-co">{company.name}</div><div className="pd-small pre">{company.address}{company.state ? ', ' + company.state : ''}</div></div>
          <div className="pd-title"><div>SALARY SLIP</div><div className="pd-small">{label}</div></div>
        </div>
        <table className="pd-table"><tbody>
          <tr><td>Employee</td><td><b>{r.name}</b></td><td>Designation</td><td>{r.designation || r.department || '—'}</td></tr>
          <tr><td>Joining date</td><td>{fmtDate(r.joiningDate)}</td><td>Days in month</td><td>{dim}</td></tr>
          <tr><td>Present / Half day</td><td>{r.P} / {r.H}</td><td>Paid leave / Absent</td><td>{r.L} / {r.A}</td></tr>
        </tbody></table>
        <table className="pd-table">
          <thead><tr><th>Earnings</th><th className="r">₹</th><th>Deductions</th><th className="r">₹</th></tr></thead>
          <tbody>
            <tr><td>Monthly salary</td><td className="r">{inr(r.pay)}</td><td>Absence ({r.absent} day{r.absent === 1 ? '' : 's'})</td><td className="r">{inr(r.deduct)}</td></tr>
            <tr><td>Allowance / incentive</td><td className="r">{inr(r.allowance)}</td><td>Advance recovered</td><td className="r">{inr(r.advance)}</td></tr>
            <tr><td><b>Total earnings</b></td><td className="r"><b>{inr(r.pay + r.allowance)}</b></td><td><b>Total deductions</b></td><td className="r"><b>{inr(r.deduct + r.advance)}</b></td></tr>
          </tbody>
        </table>
        <div className="pd-totals"><div className="grand"><span>Net pay</span><span>{inr(r.net)}</span></div><div className="pd-words">{amountInWords(r.net)}</div></div>
        <div className="pd-sign"><div>Employee signature</div><div>For {company.name}<br />{company.signature ? <img src={company.signature} alt="" className="pd-sigimg" /> : <><br /><br /></>}<br />Authorised Signatory</div></div>
      </div>
    </PrintFrame>
  );
}

/* ================= PERFORMANCE ================= */
export function Performance({ staff }) {
  const [month, setMonth] = useState(today().slice(0, 7));
  const from = month + '-01', to = month + '-31';
  const att = useCol('attendance', [['date', '>=', from], ['date', '<=', to]]);
  // only this month's records are read
  const m0 = new Date(from + 'T00:00:00').getTime();
  const m1 = new Date(addDays(addMonths(from, 1), 0) + 'T00:00:00').getTime();
  const tDue = useCol('tasks', [['due', '>=', from], ['due', '<=', to]]);
  const tDone = useCol('tasks', [['doneAt', '>=', m0], ['doneAt', '<', m1]]);
  const tasks = useMemo(() => Object.values(Object.fromEntries([...tDue, ...tDone].map((x) => [x.id, x]))), [tDue, tDone]);
  const pNew = useCol('projects', [['createdAt', '>=', m0], ['createdAt', '<', m1]]);
  const pWon = useCol('projects', [['orderConfirmedAt', '>=', m0], ['orderConfirmedAt', '<', m1]]);
  const projects = useMemo(() => Object.values(Object.fromEntries([...pNew, ...pWon].map((x) => [x.id, x]))), [pNew, pWon]);
  const visits = useCol('visits', [['date', '>=', from], ['date', '<=', to]]);
  const diary = useCol('diary', [['date', '>=', from], ['date', '<=', to]]);
  const inMonth = (ms) => ms && new Date(ms).toISOString().slice(0, 7) === month;
  const rows = useMemo(() => staff.map((s) => {
    const a = att.filter((x) => x.staffId === s.id);
    const myTasks = tasks.filter((x) => x.assigneeStaffId === s.id && !x.cancelled && ((x.due || '').slice(0, 7) === month || inMonth(x.doneAt)));
    const doneT = myTasks.filter((x) => x.doneAt && inMonth(x.doneAt));
    const onTime = doneT.filter((x) => !x.due || new Date(x.doneAt).toISOString().slice(0, 10) <= x.due);
    const timed = doneT.filter((x) => x.startedAt && x.doneAt > x.startedAt && x.doneAt - x.startedAt < 16 * 3600000);
    const avgMin = timed.length ? Math.round(timed.reduce((a, x) => a + (x.doneAt - x.startedAt), 0) / timed.length / 60000) : null;
    const sentBack = myTasks.filter((x) => (x.history || []).some((h) => /^Sent back/.test(h.text || ''))).length;
    const enq = projects.filter((p) => p.salesBy === s.id && inMonth(p.createdAt));
    const won = projects.filter((p) => p.salesBy === s.id && inMonth(p.orderConfirmedAt));
    const jobs = visits.filter((v) => v.status === 'Done' && (v.doneBy === s.name || (s.teamId && v.teamId === s.teamId)));
    const days = diary.filter((d) => d.by === s.name);
    return {
      id: s.id, name: s.name, department: s.department, present: a.filter((x) => x.status === 'P').length + a.filter((x) => x.status === 'H').length * 0.5, leave: a.filter((x) => x.status === 'L').length, absent: a.filter((x) => x.status === 'A').length,
      tasks: myTasks.length, tasksDone: doneT.length, onTime: doneT.length ? Math.round((onTime.length / doneT.length) * 100) : null, overdue: myTasks.filter(isLate).length, avgMin, sentBack,
      enquiries: enq.length, won: won.length, wonValue: won.reduce((x, p) => x + num(p.contractValue), 0), jobs: jobs.length, diary: days.length,
    };
  }), [staff, att, tasks, projects, visits, diary, month]);
  return (
    <Card title={<span className="row gap">Monthly performance <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></span>} pad={false}>
      <DataTable csvName={'performance-' + month} rows={rows} searchable initialSort={{ key: 'name' }}
        columns={[
          { key: 'name', label: 'Staff', render: (r) => <><b>{r.name}</b><div className="muted small">{r.department}</div></>, csv: (r) => r.name },
          { key: 'present', label: 'Present', align: 'r', render: (r) => <>{r.present}{r.absent ? <span className="danger-text small"> · {r.absent} A</span> : ''}{r.leave ? <span className="muted small"> · {r.leave} L</span> : ''}</>, sortValue: (r) => r.present, csv: (r) => r.present },
          { key: 'tasksDone', label: 'Tickets done', align: 'r', render: (r) => (r.tasks ? <>{r.tasksDone}/{r.tasks}{r.overdue ? <span className="danger-text small"> · {r.overdue} late</span> : ''}</> : '—'), sortValue: (r) => r.tasksDone, csv: (r) => `${r.tasksDone}/${r.tasks}` },
          { key: 'onTime', label: 'On time', align: 'r', render: (r) => (r.onTime === null ? '—' : <Badge tone={r.onTime >= 80 ? 'green' : r.onTime >= 50 ? 'amber' : 'red'}>{r.onTime}%</Badge>), sortValue: (r) => r.onTime ?? -1, csv: (r) => r.onTime ?? '' },
          { key: 'avgMin', label: 'Avg time on job', align: 'r', value: (r) => (r.avgMin === null ? '—' : r.avgMin < 60 ? r.avgMin + ' min' : Math.floor(r.avgMin / 60) + ' h ' + (r.avgMin % 60) + ' min'), sortValue: (r) => r.avgMin ?? 1e9 },
          { key: 'sentBack', label: 'Sent back', align: 'r', render: (r) => (r.sentBack ? <span className="danger-text">{r.sentBack}</span> : '—'), sortValue: (r) => r.sentBack, csv: (r) => r.sentBack },
          { key: 'enquiries', label: 'Enquiries', align: 'r', value: (r) => r.enquiries || '—', sortValue: (r) => r.enquiries },
          { key: 'won', label: 'Orders won', align: 'r', render: (r) => (r.won ? <>{r.won}<div className="muted small">{inr(r.wonValue)}</div></> : '—'), sortValue: (r) => r.wonValue, csv: (r) => `${r.won} (${r.wonValue})` },
          { key: 'jobs', label: 'Jobs done', align: 'r', value: (r) => r.jobs || '—', sortValue: (r) => r.jobs },
          { key: 'diary', label: 'Diary days', align: 'r', value: (r) => r.diary || '—', sortValue: (r) => r.diary },
        ]} />
      <p className="muted small" style={{ padding: '8px 16px' }}>Tickets: due or finished this month; avg time on job is from Start work to Complete; sent back = the giver asked for more work. Jobs done counts completed field jobs of the person's team. Orders won and enquiries use the salesperson on the client tab.</p>
    </Card>
  );
}

export const decideLeave = (l, status, note = '') => act(async () => {
  await updateDoc('leaves', l.id, { status, decidedBy: me()?.name || '', decidedAt: Date.now(), note: note || '' }, `${l.staffName} leave`);
  if (status === 'Approved') {
    for (let d = l.from; d <= l.to; d = addDays(d, 1)) await setDoc('attendance', `${d}_${l.staffId}`, { date: d, staffId: l.staffId, staffName: l.staffName, status: l.type === 'Unpaid leave' ? 'A' : 'L', leaveType: l.type }, true, 'Leave');
  }
}, status === 'Approved' ? 'Approved — attendance marked' : 'Rejected');

/* Dashboard: leave requests from the people who report to me */
export function TeamLeaveCard({ user }) {
  const leaves = useCol('leaves', [['managerId', '==', user.staffId || '_none_'], ['status', '==', 'Pending']], !!user.staffId);
  if (!leaves.length) return null;
  return (
    <Card title={<>Leave requests from your team <Badge tone="amber">{leaves.length}</Badge></>}>
      <ul className="list">{[...leaves].sort((a, b) => (a.from > b.from ? 1 : -1)).map((l) => (
        <li key={l.id} className="leave-row">
          <div className="grow"><b>{l.staffName}</b> <span className="muted small">· {l.type} · {l.days} day{l.days > 1 ? 's' : ''}</span><div className="small">{fmtDate(l.from)}{l.to !== l.from ? ' – ' + fmtDate(l.to) : ''}{l.reason ? ' · ' + l.reason : ''}</div></div>
          <button className="btn ghost sm danger" onClick={() => decideLeave(l, 'Rejected')}>Reject</button>
          <button className="btn sm" onClick={() => decideLeave(l, 'Approved')}>Approve</button>
        </li>
      ))}</ul>
    </Card>
  );
}
