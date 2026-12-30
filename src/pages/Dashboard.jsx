import { MyTasksCard, TeamLeaveCard } from './Team';
import { Reminders } from './Reminders';
import { DailySummaryCard } from './DailySummary';
import React from 'react';
import { useCol, PageHeader, Card, Stat, go, ActivityFeed, Badge, Empty, Skeleton, useLoading } from '../ui';
import { inr, sum, today, daysUntil, fmtDate, num } from '../utils';
import { STEPS, openTasks, quoteTotal } from '../workflow';
import { ROLES } from '../constants';
import { hasAny, rolesOf, roleLabel, isAdminU } from '../roles';
import { DashboardRequests } from './ClientRequests';
import { useMyDay, MyDayList } from '../shell';

const has = (u, ...r) => hasAny(u, ...r);

export default function Dashboard({ user }) {
  const t = today();
  const month = t.slice(0, 7);
  const money = has(user, 'accounts', 'sales', 'stores');
  const orders = useCol('projects', [['status', '==', 'Order']], true, { office: true });
  const enquiries = useCol('projects', [['status', '==', 'Enquiry']], has(user, 'sales'), { office: true });
  const invoices = useCol('invoices', [['status', '==', 'Active']], has(user, 'accounts'));
  const payments = useCol('payments', [['date', '>=', month + '-01']], money);
  const openC = useCol('complaints', [['status', 'in', ['Open', 'Assigned', 'In Progress']]], has(user, 'service', 'projects'));
  const amcs = useCol('amcs', [], has(user, 'service'));
  const visits = useCol('visits', [['date', '==', t]]);
  const staff = useCol('staff');
  const attendance = useCol('attendance', [['date', '==', t]]);
  const activity = useCol('activity', [], true, { orderBy: ['at', 'desc'], limit: 12 });

  const due = invoices.filter((i) => i.status !== 'Cancelled').map((i) => ({ ...i, bal: num(i.total) - num(i.paid) })).filter((i) => i.bal > 0.5);
  const overdue = due.filter((i) => i.dueDate && i.dueDate < t);
  const critical = openC.filter((c) => c.priority?.startsWith('Critical'));
  const unassigned = openC.filter((c) => c.status === 'Open');
  const amcSoon = amcs.filter((a) => a.status === 'Active' && daysUntil(a.end) <= 30);
  const late = orders.filter((p) => p.expectedHandover && p.expectedHandover < t);
  const present = attendance.filter((a) => a.status === 'P').length;
  const activeStaff = staff.filter((s) => s.active !== false).length;

  // Workflow tasks for this user's team
  const tasks = orders.flatMap((p) => openTasks(p, rolesOf(user)).map((s) => ({ p, s })));
  const stepCount = STEPS.map((s) => ({ ...s, n: orders.filter((p) => openTasks(p, 'admin').some((x) => x.key === s.key)).length }));


  const hour = new Date().getHours();
  return (
    <div className="page">
      <PageHeader title={`Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, ${(user.name || '').split(' ')[0]}`} sub={`${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${roleLabel(user)}`} />
      <div className="md-top">
      <MyDayCard user={user} />
      <div className="md-side">
      <div className="stats">
        {orderStats(user, [
          ['money', money && <Stat key="money" label="Received this month" value={inr(sum(payments, 'amount'))} sub={`${payments.length} payments`} tone="green" onClick={has(user, 'accounts') ? () => go('billing/payments') : undefined} />],
          ['due', has(user, 'accounts') && <Stat key="due" label="Invoices outstanding" value={inr(sum(due, 'bal'))} sub={`${overdue.length} overdue`} tone={overdue.length ? 'red' : ''} onClick={() => go('billing')} />],
          ['enq', has(user, 'sales') && <Stat key="enq" label="Open enquiries" value={enquiries.length} sub={inr(sum(enquiries, quoteTotal)) + ' quoted'} onClick={() => go('enquiries')} />],
          ['orders', <Stat key="orders" label="Active orders" value={orders.length} sub={late.length ? `${late.length} past target date` : 'All on track'} tone={late.length ? 'amber' : ''} onClick={() => go('orders')} />],
          ['steps', <Stat key="steps" label={isAdminU(user) ? 'Steps waiting' : 'Waiting for my team'} value={tasks.length} sub={tasks.length ? 'Open the list below' : 'Nothing pending'} tone={tasks.length ? 'amber' : 'green'} onClick={() => go('orders')} />],
          ['cmp', has(user, 'service', 'projects') && <Stat key="cmp" label="Open complaints" value={openC.length} sub={critical.length ? `${critical.length} critical` : `${unassigned.length} not assigned`} tone={critical.length ? 'red' : ''} onClick={() => go('service/complaints')} />],
          ['amc', has(user, 'service') && <Stat key="amc" label="AMC renewals (30 days)" value={amcSoon.length} tone={amcSoon.length ? 'amber' : ''} onClick={() => go('service/amc')} />],
          ['jobs', <Stat key="jobs" label="Field jobs today" value={visits.length} sub={`${visits.filter((v) => v.status === 'Done').length} done`} onClick={has(user, 'service', 'projects') ? () => go('service/visits') : undefined} />],
          ['staff', <Stat key="staff" label="Staff present" value={`${present}/${activeStaff}`} sub="Today" onClick={has(user, 'accounts') ? () => go('staff/attendance') : undefined} />],
        ])}
      </div>
      {visits.length > 0 && (
        <Card title={`Field jobs today (${visits.length})`} className="md-jobs">
          <ul className="attention">{visits.slice().sort((a, b) => (a.time || '').localeCompare(b.time || '')).slice(0, 6).map((v) => (
            <li key={v.id} onClick={() => go('service/visits/' + v.id)}><Badge tone={v.status === 'Done' ? 'green' : v.type?.startsWith('Breakdown') ? 'red' : 'blue'}>{v.status === 'Done' ? 'Done' : v.time || 'Today'}</Badge><span>{v.clientName}<span className="muted small"> · {v.type?.replace(' / Complaint', '')}{v.teamName ? ' · ' + v.teamName : ''}</span></span><span className="chev">›</span></li>
          ))}</ul>
          {visits.length > 6 && <button className="link small" onClick={() => go('calendar/teams')}>See all on the calendar</button>}
        </Card>
      )}
      </div>
      </div>
      {isAdminU(user) && <DailySummaryCard />}

      <DashboardRequests user={user} />
      <MyTasksCard user={user} />
      <TeamLeaveCard user={user} />
      <Reminders user={user} />

      <div className="grid-2">
        <Card title={isAdminU(user) ? `Orders waiting on a team (${tasks.length})` : `Waiting for your team (${tasks.length})`}>
          {tasks.length === 0 ? <Empty>Nothing is waiting for your team</Empty> : (
            <ul className="attention">
              {tasks.slice(0, 16).map(({ p, s }) => (
                <li key={p.id + s.key} onClick={() => go('orders/' + p.id)}><Badge tone="blue">{s.label}</Badge><span>{p.clientName} — {p.title}{isAdminU(user) && <span className="muted small"> · {s.team}</span>}</span><span className="chev">›</span></li>
              ))}
            </ul>
          )}
        </Card>
        {hasAny(user, 'projects') ? (
          <Card title="Where orders are waiting">
            <div className="bars">
              {stepCount.map((x) => (
                <div key={x.key} className="bar-row"><span className="bar-l">{x.label} <span className="muted small">· {x.team}</span></span><div className="bar"><div style={{ width: (x.n / Math.max(1, ...stepCount.map((y) => y.n))) * 100 + '%' }} /></div><b>{x.n}</b></div>
              ))}
            </div>
          </Card>
        ) : <Card title="Latest updates across teams"><ActivityFeed items={activity.slice(0, 8)} /></Card>}
      </div>
      {hasAny(user, 'projects') && <Card title="Latest updates across teams"><ActivityFeed items={activity} /></Card>}
    </div>
  );
}

// Most important numbers first for each person's job
const STAT_ORDER = {
  admin: ['money', 'due', 'orders', 'enq', 'cmp', 'steps', 'staff', 'jobs', 'amc'],
  sales: ['enq', 'steps', 'orders', 'money'],
  accounts: ['due', 'money', 'steps', 'orders', 'staff'],
  stores: ['steps', 'orders', 'money'],
  projects: ['steps', 'jobs', 'cmp', 'orders', 'staff'],
  service: ['cmp', 'amc', 'jobs', 'steps', 'orders'],
  drawing: ['steps', 'orders'],
};
function orderStats(user, list) {
  const r = rolesOf(user);
  const key = ['admin', 'accounts', 'sales', 'service', 'projects', 'stores', 'drawing'].find((k) => r.includes(k));
  const order = STAT_ORDER[key] || [];
  const rank = (k) => { const i = order.indexOf(k); return i === -1 ? 99 : i; };
  return list.filter(([, el]) => el).sort((a, b) => rank(a[0]) - rank(b[0])).map(([, el]) => el);
}

/* My day grouped by kind (Payment overdue, AMC renewal, Complaint…), worst first; each group opens and closes */
const TONE_RANK = { red: 0, amber: 1, blue: 2, green: 3 };
const groupName = (x) => String(x.tag || 'Other').split(' — ')[0].replace(/\s+\d+ days late$/, ' late').trim();
function MyDayGroups({ items }) {
  const groups = [];
  items.forEach((x) => { const g = groupName(x); let e = groups.find((y) => y.g === g); if (!e) { e = { g, list: [] }; groups.push(e); } e.list.push(x); });
  groups.forEach((e) => { e.tone = e.list.reduce((t, x) => (TONE_RANK[x.tone] ?? 9) < (TONE_RANK[t] ?? 9) ? x.tone : t, 'green'); });
  groups.sort((a, b) => (TONE_RANK[a.tone] ?? 9) - (TONE_RANK[b.tone] ?? 9) || b.list.length - a.list.length);
  const key = 'dc_myday_open';
  const [open, setOpenS] = React.useState(() => { try { const v = JSON.parse(sessionStorage.getItem(key) || 'null'); if (v) return v; } catch { /* ignore */ } return groups.slice(0, 3).map((e) => e.g); });
  const setOpen = (v) => { setOpenS(v); try { sessionStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ } };
  const [all, setAll] = React.useState([]);
  if (groups.length === 1) return <MyDayList items={items} limit={60} />;
  return (
    <div className="md-groups">
      {groups.map((e) => {
        const isOpen = open.includes(e.g); const many = e.list.length > 4 && !all.includes(e.g);
        return (
          <section key={e.g} className={'md-group ' + e.tone}>
            <button type="button" className="md-ghead" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? open.filter((x) => x !== e.g) : [...open, e.g])}>
              <span className={'md-dot ' + e.tone} aria-hidden="true" /><b>{e.g}</b><span className="md-gcount">{e.list.length}</span>
              {!isOpen && <span className="md-gpeek">{e.list.slice(0, 2).map((x) => x.text.split(/ owes | · |: /)[0]).join(', ')}{e.list.length > 2 ? '…' : ''}</span>}
              <span className="chev" aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
            </button>
            {isOpen && <>
              <MyDayList items={e.list.map((x) => ({ ...x, tag: x.tag && x.tag.includes(' — ') ? x.tag.split(' — ').slice(1).join(' — ') : '' }))} limit={many ? 4 : 60} />
              {many && <button className="link small md-more" onClick={() => setAll([...all, e.g])}>Show all {e.list.length}</button>}
            </>}
          </section>
        );
      })}
    </div>
  );
}

/* The short list at the top: what needs this person today (client requests, tasks and team leave have their own cards below) */
function MyDayCard({ user }) {
  const all = useMyDay();
  const loading = useLoading();
  const below = (x) => x.k.startsWith('req') ? 'from clients' : x.k.startsWith('task') ? 'tasks due' : x.k.startsWith('leave') && x.go === 'dashboard' ? 'leave to approve' : x.k.startsWith('w') ? 'order steps for your team' : null;
  const own = all.filter((x) => !below(x));
  const counts = {};
  all.forEach((x) => { const g = below(x); if (g) counts[g] = (counts[g] || 0) + (x.k === 'wait-all' ? Number(x.text.split(' ')[0]) || 1 : 1); });
  const red = all.filter((x) => x.tone === 'red').length;
  return (
    <Card className="myday-card" title={<>Your day {all.length > 0 && <Badge tone={red ? 'red' : 'amber'}>{all.length} waiting</Badge>}</>}>
      {all.length === 0 && loading ? <Skeleton rows={4} /> : all.length === 0 ? <Empty>Nothing is waiting for you right now</Empty> : (<>
        {Object.keys(counts).length > 0 && <p className="myday-sum">{Object.entries(counts).map(([k, n]) => <span key={k}><b>{n}</b> {k}</span>)}<span className="muted small">— see below</span></p>}
        {own.length > 0 && <MyDayGroups items={own} />}
      </>)}
    </Card>
  );
}
