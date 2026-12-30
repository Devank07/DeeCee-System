import { quoteClientNo } from './utils';
// The frame around every office page: grouped side menu, top bar (search, + New, notifications)
// and "My day" — the one list of things waiting for this person, shared by the bell and the home page.
import { PROBLEMS } from './pages/SiteWork';
const PROBLEM_ROLES = Object.fromEntries(PROBLEMS.map((x) => [x.k, x.roles]));
import { getPrefs, onPrefs, pref } from './prefs';
import { setOfficeList, initOfficeView, setOfficeView, useOfficeView } from './office';
import { officesOf } from './proposal';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useCol, go, useSettings, Modal, Field, Select, useDoc } from './ui';
import { NAV, NAV_GROUPS } from './constants';
import { openTasks, quoteTotal } from './workflow';
import { rolesOf, hasAny, isAdminU, isOfficeU } from './roles';
import { REQ_TYPES, reqSummary } from './pages/ClientRequests';
import { inr, num, today, daysUntil, fmtDate, shortRef } from './utils';
import { ClientForm } from './pages/Clients';
import { TaskForm, MyLeave } from './pages/Team';
import { ComplaintForm } from './pages/Service';
import { InvoiceForm, PaymentForm } from './pages/shared';
import { DiaryForm } from './pages/Calendar';
import { NavIcon, Icon } from './icons';
import { reportsUnder } from './org';

/* ================= My day: everything waiting for this person ================= */
const TONE_RANK = { red: 0, amber: 1, blue: 2, grey: 3 };
const mineTask = (x, user) => (user.staffId && x.assigneeStaffId === user.staffId) || x.assigneeUid === user.id;

export function useMyDayData(user, company) {
  const t = today();
  const office = isOfficeU(user);
  const admin = isAdminU(user);
  const has = (...r) => hasAny(user, ...r);
  const orders = useCol('projects', [['status', '==', 'Order']], office);
  const enquiries = useCol('projects', [['status', '==', 'Enquiry']], has('sales'));
  const reqs = useCol('clientRequests', [['status', '==', 'New']], office);
  const tasks = useCol('tasks', [['status', 'in', ['Open', 'In progress']]], office);
  const checkTasks = useCol('tasks', [['byUid', '==', user.id], ['status', '==', 'Done']], office);
  const staffAll = useCol('staff', [], office);
  const backup = useDoc('settings', admin ? 'backup' : null);
  const coApproved = useCol('changeOrders', [['status', '==', 'Approved'], ['applied', '==', false]], office && (admin || hasAny(user, 'sales', 'accounts')));
  const qrNew = useCol('liftReports', [['status', '==', 'New']], office && (admin || rolesOf(user).includes('service')));
  const webNew = useCol('webRequests', [['status', '==', 'New']], office && (admin || has('sales', 'service')));
  const teamLeave = useCol('leaves', [['managerId', '==', user.staffId || '_none_'], ['status', '==', 'Pending']], !!user.staffId);
  const allLeave = useCol('leaves', [['status', '==', 'Pending']], has('accounts'));
  const complaints = useCol('complaints', [['status', 'in', ['Open', 'Assigned', 'In Progress']]], has('service'));
  const overdueInv = useCol('invoices', [['dueDate', '<', t]], has('accounts'));
  const amcs = useCol('amcs', [['status', '==', 'Active']], has('service'));
  const items = useCol('items', [], has('stores') && !!company.useStock);
  const siteIssues = useCol('siteIssues', [['status', '==', 'Open']], has('projects', 'stores', 'service', 'sales'));

  return useMemo(() => {
    const out = [];
    const add = (x) => out.push(x);
    // AMC renewal offers to send / remind today
    if (has('service')) amcs.filter((a) => a.status === 'Active' && !a.renewal?.lost && daysUntil(a.end) <= 60 && daysUntil(a.end) >= -60 && (!a.renewal?.nextDate || a.renewal.nextDate <= t) && (a.renewal?.offers?.length || daysUntil(a.end) <= 45)).forEach((a) => add({
      k: 'ren' + a.id, tone: daysUntil(a.end) < 0 ? 'red' : 'amber', tag: a.renewal?.offers?.length ? 'AMC renewal — remind' : 'AMC renewal — send offer', text: `${a.clientName} · ${a.number} ${daysUntil(a.end) < 0 ? 'ended' : 'ends'} ${fmtDate(a.end)}`, go: 'service/renewals', area: 'Service',
    }));
    // problems reported from site by the technicians
    siteIssues.filter((x) => has(...(PROBLEM_ROLES[x.type] || ['projects']))).forEach((x) => add({
      k: 'si' + x.id, tone: 'red', tag: 'Problem from site', text: `${x.clientName || x.jobTitle || 'Site'} — ${x.label}${x.note ? ': ' + x.note : ''} (${x.by || x.teamName || ''})`,
      go: x.projectId ? 'orders/' + x.projectId : 'service', area: x.type === 'material' ? 'Material' : 'Orders', at: x.at,
    }));
    // client requests for my team
    reqs.filter((r) => has(...(REQ_TYPES[r.type] || REQ_TYPES.message).roles)).forEach((r) => add({
      k: 'req' + r.id, tone: r.type === 'quote' || r.type === 'payment' ? 'red' : 'amber', tag: (REQ_TYPES[r.type] || REQ_TYPES.message).label,
      text: `${r.clientName || 'Client'} — ${reqSummary(r)}`, go: 'dashboard', area: 'Clients', at: r.at,
    }));
    // my tasks due today or late
    // tickets my people finished — read the report and close
    checkTasks.filter((x) => !x.cancelled).forEach((x) => add({
      k: 'tdone' + x.id + (x.doneAt || ''), tone: 'blue', tag: 'Ticket done — check', text: `${x.number ? x.number + ' · ' : ''}${x.title}${x.clientName ? ' · ' + x.clientName : ''} — by ${x.doneBy || x.assigneeName}: ${String(x.report || '').slice(0, 80)}`, go: 'tasks/by-me/' + x.id, area: 'My tasks',
    }));
    coApproved.forEach((c) => add({ k: 'co' + c.id, tone: 'green', tag: 'Extra work approved by client', text: `${c.number} · ${c.clientName} · ${c.title} — add it to the order value`, go: 'orders/' + c.projectId, area: 'Sales' }));
    // weekly backup reminder for the owner
    if (admin && backup !== undefined && (!backup?.at || Date.now() - backup.at > 7 * 86400000)) add({ k: 'backup' + (backup?.at || 0), tone: 'amber', tag: 'Weekly backup', text: backup?.at ? `Last backup downloaded ${Math.floor((Date.now() - backup.at) / 86400000)} days ago — download a fresh copy and keep it on Google Drive or a pen drive` : 'No backup downloaded yet — download one and keep it on Google Drive or a pen drive', go: 'settings/data', area: 'Admin' });
    webNew.forEach((r) => {
      if (r.kind === 'problem' ? !(admin || has('service')) : !(admin || has('sales'))) return;
      add(r.kind === 'problem'
        ? { k: 'xweb' + r.id, tone: 'red', tag: 'Lift problem (website)', text: `${r.name}${r.liftCode ? ' · ' + r.liftCode : ''}: ${r.message || ''}`.slice(0, 160), go: 'service', area: 'Service' }
        : { k: 'xweb' + r.id, tone: 'amber', tag: 'Website enquiry', text: `${r.company || r.name}${r.city ? ' · ' + r.city : ''}${r.liftType ? ' · ' + r.liftType : ''} · ${r.phone}`, go: 'enquiries', area: 'Sales' });
    });
    qrNew.forEach((r) => add({ k: 'qr' + r.id, tone: 'red', tag: 'Lift problem reported (QR)', text: `${r.issue}${r.phone ? ' · ' + r.phone : ''}`, go: 'service/lifts', area: 'Service' }));
    // tickets of my people that are past their due date (owner: everyone's) — so nothing slips
    const team = reportsUnder(user.staffId, staffAll);
    // escalation: 2+ days late → the person's managers; 4+ days late → the owner too
    const late = (x) => Math.round((new Date(t) - new Date(x.due)) / 86400000);
    tasks.filter((x) => !x.cancelled && x.due && x.due < t && !mineTask(x, user) && x.byUid !== user.id && ((team.has(x.assigneeStaffId) && late(x) >= 2) || (admin && late(x) >= 4))).forEach((x) => add({
      k: 'tlate' + x.id, tone: 'red', tag: `Ticket ${late(x)} days late — ` + (x.assigneeName || ''), text: `${x.number ? x.number + ' · ' : ''}${x.title}${x.clientName ? ' · ' + x.clientName : ''} (due ${fmtDate(x.due)})`, go: 'tasks/all/' + x.id, area: 'Team',
    }));
    tasks.filter((x) => !x.cancelled && x.byUid === user.id && x.due && x.due < t && !mineTask(x, user)).forEach((x) => add({
      k: 'tlate' + x.id, tone: 'red', tag: 'Your ticket overdue — ' + (x.assigneeName || ''), text: `${x.number ? x.number + ' · ' : ''}${x.title}${x.clientName ? ' · ' + x.clientName : ''} (due ${fmtDate(x.due)})`, go: 'tasks/by-me/' + x.id, area: 'Team',
    }));
    tasks.filter((x) => !x.cancelled && mineTask(x, user) && (!x.due || x.due <= t)).forEach((x) => add({
      k: 'task' + x.id, tone: x.due && x.due < t ? 'red' : 'amber', tag: x.due && x.due < t ? 'Task overdue' : 'Task due',
      text: `${x.number ? x.number + ' · ' : ''}${x.title}${x.clientName ? ' · ' + x.clientName : ''}${x.byName ? ' — from ' + x.byName : ''}`, go: 'tasks/mine/' + x.id, area: 'My tasks',
    }));
    // leave to approve
    const leaveIds = new Set();
    [...teamLeave, ...allLeave].forEach((l) => {
      if (leaveIds.has(l.id)) return; leaveIds.add(l.id);
      add({ k: 'leave' + l.id, tone: 'amber', tag: 'Leave to approve', text: `${l.staffName} — ${l.type}, ${l.days} day${l.days > 1 ? 's' : ''} from ${fmtDate(l.from)}`, go: teamLeave.some((x) => x.id === l.id) ? 'dashboard' : 'staff/leave', area: 'Team' });
    });
    // complaints
    complaints.forEach((c) => {
      const crit = c.priority?.startsWith('Critical');
      if (!crit && c.status !== 'Open') return;
      add({ k: 'cmp' + c.id, tone: crit ? 'red' : 'amber', tag: crit ? 'Critical complaint' : 'Complaint — no team', text: `${c.clientName}: ${c.issue}`, go: 'service/complaints/' + c.id, area: 'Service' });
    });
    // money owed past due date
    overdueInv.filter((i) => i.status !== 'Cancelled' && num(i.total) - num(i.paid) > 0.5).forEach((i) => add({
      k: 'inv' + i.id, tone: 'red', tag: 'Payment overdue', text: `${i.clientName} owes ${inr(num(i.total) - num(i.paid))} (${i.number}, due ${fmtDate(i.dueDate)})`, go: 'billing/invoices/' + i.id, area: 'Money',
    }));
    // sales
    enquiries.forEach((p) => {
      if (quoteTotal(p) <= 0) add({ k: 'np' + p.id, tone: 'amber', tag: 'Price to enter', text: `${p.clientName} — ${p.title || 'quotation'}`, go: 'orders/' + p.id, area: 'Sales' });
      else if (p.enquiry?.followUpDate && p.enquiry.followUpDate <= t) add({ k: 'fu' + p.id, tone: p.enquiry.followUpDate < t ? 'amber' : 'blue', tag: 'Follow-up', text: `${p.clientName} — ${p.title || ''}${p.enquiry.followUpDate < t ? ' (since ' + fmtDate(p.enquiry.followUpDate) + ')' : ''}`, go: 'enquiries', area: 'Sales' });
    });
    // orders waiting on my team
    const waiting = orders.flatMap((p) => openTasks(p, rolesOf(user)).map((s) => ({ p, s })));
    if (admin && waiting.length > 6) {
      add({ k: 'wait-all', tone: 'blue', tag: 'Orders waiting', text: `${waiting.length} steps are waiting on teams — see where`, go: 'orders', area: 'Orders' });
    } else {
      waiting.forEach(({ p, s }) => add({ k: 'w' + p.id + s.key, tone: 'blue', tag: s.label, text: `${p.clientName} — ${p.title || p.code || ''}${admin ? ' · ' + s.team : ''}`, go: 'orders/' + p.id, area: 'Orders' }));
    }
    if (has('projects')) orders.filter((p) => p.install?.handover && !p.handoverAt).forEach((p) => add({ k: 'pho' + p.id, tone: 'amber', tag: 'Handed over on site', text: `${p.clientName} — signed by ${p.install.handover.clientName}. Confirm the handover`, go: 'orders/' + p.id, area: 'Orders', at: p.install.handover.at }));
    if (has('projects')) orders.filter((p) => p.expectedHandover && p.expectedHandover < t).forEach((p) => add({ k: 'late' + p.id, tone: 'amber', tag: 'Delayed', text: `${p.clientName} — past target handover (${fmtDate(p.expectedHandover)})`, go: 'orders/' + p.id, area: 'Orders' }));
    items.filter((i) => num(i.stock) <= num(i.minStock)).forEach((i) => add({ k: 'stk' + i.id, tone: 'amber', tag: 'Low stock', text: `${i.name}: ${i.stock} ${i.unit || ''} left (min ${i.minStock})`, go: 'inventory/items', area: 'Material' }));
    return out.sort((a, b) => TONE_RANK[a.tone] - TONE_RANK[b.tone]);
  }, [siteIssues, reqs, tasks, checkTasks, staffAll, qrNew, webNew, coApproved, backup, teamLeave, allLeave, complaints, overdueInv, enquiries, orders, amcs, items, user]);
}

const MyDayCtx = createContext([]);
export const MyDayProvider = ({ user, children }) => {
  const company = useSettings();
  const all = useMyDayData(user, company);
  // sections the person switched off in My settings
  const [hide, setHide] = useState(() => getPrefs().mydayHide || []);
  useEffect(() => onPrefs((p) => setHide(p.mydayHide || [])), []);
  const items = useMemo(() => (hide.length ? all.filter((i) => !hide.includes(i.area)) : all), [all, hide.join('|')]);
  return <MyDayCtx.Provider value={items}>{children}</MyDayCtx.Provider>;
};
export const useMyDay = () => useContext(MyDayCtx);

export function MyDayList({ items, limit = 50, onPick }) {
  return (
    <ul className="attention myday-list">
      {items.slice(0, limit).map((a) => (
        <li key={a.k} onClick={() => { onPick?.(a); go(a.go); }}>
          <span className={'md-dot ' + a.tone} aria-hidden="true" />
          <span className="md-body"><span className={'md-tag ' + a.tone}>{a.tag}</span><span className="md-text">{a.text}</span></span>
          <span className="chev">›</span>
        </li>
      ))}
    </ul>
  );
}

/* ================= Grouped side menu ================= */
const readCollapsed = () => { try { return JSON.parse(localStorage.getItem('dc_nav_closed') || '[]'); } catch { return []; } };
export function SideNav({ allowed, current, badges, phoneTabs = [] }) {
  const inTabs = new Set(phoneTabs.map((n) => n.key));
  const [closed, setClosed] = useState(readCollapsed);
  const toggle = (g) => {
    const n = closed.includes(g) ? closed.filter((x) => x !== g) : [...closed, g];
    setClosed(n); try { localStorage.setItem('dc_nav_closed', JSON.stringify(n)); } catch { /* ignore */ }
  };
  return (
    <nav className="side-nav">
      {NAV_GROUPS.map((g) => {
        const list = allowed.filter((n) => (n.group || 'home') === g.key);
        if (!list.length) return null;
        const isClosed = g.label && closed.includes(g.key) && !list.some((n) => n.key === current);
        const total = list.reduce((s, n) => s + (badges[n.key] || 0), 0);
        return (
          <div key={g.key} className={'nav-group' + (list.every((n) => inTabs.has(n.key)) ? ' all-in-tabs' : '')}>
            {g.label && (
              <button className="nav-head" onClick={() => toggle(g.key)} aria-expanded={!isClosed}>
                <span>{g.label}</span>
                {isClosed && total > 0 && <span className="nav-badge">{total}</span>}
                <span className={'nav-caret' + (isClosed ? ' closed' : '')}>▾</span>
              </button>
            )}
            {!isClosed && list.map((n) => (
              <a key={n.key} href={'#/' + n.key} className={(current === n.key ? 'on' : '') + (inTabs.has(n.key) ? ' in-tabs' : '')}>
                <span className="ico"><NavIcon k={n.key} size={19} /></span><span className="nav-l">{n.label}</span>
                {badges[n.key] > 0 && <span className="nav-badge" title="Waiting for your team">{badges[n.key]}</span>}
              </a>
            ))}
          </div>
        );
      })}
    </nav>
  );
}

/* ================= Phone: bottom tab bar with the pages this person uses most ================= */
const PHONE_TABS = {
  admin: ['dashboard', 'orders', 'enquiries', 'billing'],
  sales: ['dashboard', 'enquiries', 'clients', 'orders'],
  projects: ['dashboard', 'orders', 'calendar', 'tech'],
  service: ['dashboard', 'service', 'calendar', 'tech'],
  accounts: ['dashboard', 'billing', 'orders', 'tasks'],
  stores: ['dashboard', 'orders', 'inventory', 'tasks'],
  drawing: ['drawings', 'orders', 'tasks'],
};
const SHORT = { dashboard: 'My day', enquiries: 'Enquiries', orders: 'Orders', clients: 'Clients', billing: 'Billing', calendar: 'Calendar', tech: 'Field app', service: 'Service', tasks: 'Tasks', inventory: 'Material', staff: 'Staff', reports: 'Reports', gallery: 'Gallery' };
export function phoneTabsFor(user, allowed) {
  // each person can choose their own four tabs in My settings
  const own = pref('phoneTabs');
  if (Array.isArray(own) && own.length) { const t = [...new Set(own)].map((k) => allowed.find((n) => n.key === k)).filter(Boolean).slice(0, 4); if (t.length) return t; }
  const r = rolesOf(user);
  const key = ['admin', 'sales', 'projects', 'service', 'accounts', 'stores', 'drawing'].find((k) => r.includes(k));
  const want = [...(PHONE_TABS[key] || []), ...r.flatMap((k) => PHONE_TABS[k] || []), 'tasks', 'orders'];
  return [...new Set(want)].map((k) => allowed.find((n) => n.key === k)).filter(Boolean).slice(0, 4);
}
export function PhoneNav({ user, allowed, current, badges, onMenu }) {
  const [, redraw] = useState(0);
  useEffect(() => onPrefs(() => redraw((x) => x + 1)), []);
  const tabs = phoneTabsFor(user, allowed);
  const inTabs = tabs.some((n) => n.key === current);
  return (
    <nav className="phone-nav" aria-label="Main">
      {tabs.map((n) => (
        <a key={n.key} href={'#/' + n.key} className={current === n.key ? 'on' : ''}>
          <span className="pn-ico"><NavIcon k={n.key} size={22} /></span><span>{SHORT[n.key] || n.label}</span>
          {badges[n.key] > 0 && <i className="pn-dot">{badges[n.key]}</i>}
        </a>
      ))}
      <button className={!inTabs ? 'on' : ''} onClick={onMenu}><span className="pn-ico"><NavIcon k="more" size={22} /></span><span>{inTabs ? 'More' : SHORT[current] || 'More'}</span></button>
    </nav>
  );
}

/* ================= Top bar ================= */
export function TopBar({ user, title, onMenu }) {
  const [searchOpen, setSearchOpen] = useState(false);
  return (
    <div className={'topbar2' + (searchOpen ? ' searching' : '')}>
      <button className="icon-btn tb-menu" onClick={onMenu} aria-label="Menu"><NavIcon k="more" size={22} /></button>
      <b className="tb-title">{title}</b>
      <GlobalSearch user={user} open={searchOpen} setOpen={setSearchOpen} />
      <div className="tb-actions">
        <button className="icon-btn tb-search-btn" onClick={() => setSearchOpen(true)} aria-label="Search"><Icon k="search" size={20} /></button>
        <OfficeSwitch />
        <NewMenu user={user} />
        <Bell />
      </div>
    </div>
  );
}

/* ---------- offices: which office's work the lists show ---------- */
export function OfficeBoot({ user }) {
  const company = useSettings();
  const staff = useDoc('staff', user.staffId || null);
  const names = officesOf(company).map((o) => o.name);
  useEffect(() => { setOfficeList(names); }, [names.join('|')]);
  useEffect(() => { if (names.length) initOfficeView(user.id, staff?.office, isAdminU(user), user.prefs?.officeView, user.officeLock); }, [names.join('|'), staff?.office, user.id, user.officeLock]);
  return null;
}
function OfficeSwitch() {
  const { view, names, multi, locked } = useOfficeView();
  if (!multi) return null;
  if (locked) return <span className="badge grey" title="You see this office only">{view}</span>;
  return (
    <select className={'office-switch' + (view !== 'all' ? ' on' : '')} value={view} onChange={(e) => setOfficeView(e.target.value)} aria-label="Office" title="Show the work of one office, or all">
      <option value="all">All offices</option>
      {names.map((n) => <option key={n} value={n}>{n}</option>)}
    </select>
  );
}

/* ---------- one search for everything ---------- */
export function GlobalSearch({ user, open: mobileOpen, setOpen: setMobileOpen }) {
  const [active, setActive] = useState(false); // load data only once someone starts searching
  const has = (...r) => hasAny(user, ...r);
  const clients = useCol('clients', [], active && has('sales', 'service', 'accounts'));
  const projects = useCol('projects', [], active);
  const invoices = useCol('invoices', [], active && has('accounts'));
  const complaints = useCol('complaints', [], active && has('service', 'projects'));
  const staff = useCol('staff', [], active);
  const [q, setQ] = useState('');
  // gallery holds pictures — never load it all; look a code up directly (CAB-014)
  const codeQ = /^[a-z]{2,4}-?\d{1,4}$/i.test(q.trim()) ? q.trim().toUpperCase().replace(/^([A-Z]+)-?(\d+)$/, (m, a, n) => `${a}-${n.padStart(3, '0')}`) : '';
  const photos = useCol('gallery', [['code', '==', codeQ || '_']], active && has('sales') && !!codeQ);
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const box = useRef(null);
  useEffect(() => {
    const key = (e) => {
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !/input|textarea|select/i.test(document.activeElement?.tagName || ''))) { e.preventDefault(); setMobileOpen?.(true); setTimeout(() => box.current?.focus(), 0); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => { if (mobileOpen) setTimeout(() => box.current?.focus(), 0); }, [mobileOpen]);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    const digits = s.replace(/\D/g, '');
    const hit = (txt) => String(txt || '').toLowerCase().includes(s);
    const phoneHit = (ph) => digits.length >= 3 && String(ph || '').replace(/\D/g, '').includes(digits);
    const out = [];
    const cnoOf = (cid) => [...new Set(projects.filter((p) => p.clientId === cid && !['Lost', 'Cancelled'].includes(p.status)).map(quoteClientNo).filter(Boolean))].join(', ');
    clients.forEach((c) => { if (hit(c.name) || hit(c.company) || hit(c.contactPerson) || phoneHit(c.phone) || hit(c.email) || hit(c.gstin) || hit(c.city)) out.push({ k: 'c' + c.id, title: c.name, sub: [c.company, cnoOf(c.id), c.phone, c.city].filter(Boolean).join(' · '), go: 'clients/' + c.id, kind: 'Client' }); });
    projects.forEach((p) => {
      const quote = p.status === 'Enquiry';
      if (hit(p.code) || hit(p.oldCode) || hit(p.quoteNo) || hit(p.quote?.refNo) || hit(p.title) || hit(p.siteAddress) || ((hit(p.clientName) || hit(p.clientCompany) || hit(shortRef(p.quote?.refNo || p.quoteNo)) || phoneHit(p.contactPhone)) && !out.some((o) => o.k === 'c' + p.clientId)))
        out.push({ k: 'p' + p.id, title: p.clientName + (p.title ? ' — ' + p.title : ''), sub: [p.code || p.quote?.refNo || p.quoteNo, p.status].filter(Boolean).join(' · '), go: 'orders/' + p.id, kind: quote ? 'Quote' : 'Order' });
    });
    invoices.forEach((i) => { if (hit(i.number) || (digits.length >= 3 && String(i.number || '').replace(/\D/g, '').endsWith(digits))) out.push({ k: 'i' + i.id, title: `${i.number} — ${i.clientName}`, sub: [quoteClientNo(projects.find((p) => p.id === i.projectId)), inr(i.total), fmtDate(i.date)].filter(Boolean).join(' · '), go: 'billing/invoices/' + i.id, kind: 'Invoice' }); });
    complaints.forEach((c) => { if (hit(c.number) || (hit(c.issue) && s.length >= 4)) out.push({ k: 'm' + c.id, title: `${c.number || 'Complaint'} — ${c.clientName}`, sub: [c.status, c.issue].filter(Boolean).join(' · '), go: 'service/complaints/' + c.id, kind: 'Complaint' }); });
    photos.forEach((g) => { if (hit(g.code) || hit(g.title)) out.push({ k: 'g' + g.id, title: `${g.code}${g.title ? ' — ' + g.title : ''}`, sub: g.type === 'video' ? 'Gallery video' : 'Gallery photo', go: 'gallery', kind: 'Gallery', thumb: g.thumb }); });
    staff.forEach((m) => { if (hit(m.name) || phoneHit(m.phone) || hit(m.empCode)) out.push({ k: 's' + m.id, title: m.name, sub: [m.designation || m.department, m.phone].filter(Boolean).join(' · '), go: has('accounts', 'projects', 'service') ? 'staff/directory' : 'tasks', kind: 'Staff', phone: m.phone }); });
    return out.slice(0, 16);
  }, [q, clients, projects, invoices, photos, complaints, staff]);
  useEffect(() => setSel(0), [q]);
  const close = () => { setQ(''); setOpen(false); setMobileOpen?.(false); box.current?.blur(); };
  const pick = (r) => { go(r.go); close(); };
  const loading = active && q.trim().length >= 2 && !projects.length && !staff.length;
  return (
    <div className={'gsearch' + (mobileOpen ? ' open' : '')}>
      <span className="gs-ico" aria-hidden="true"><Icon k="search" size={15} /></span>
      <input ref={box} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => { setActive(true); setOpen(true); }} onBlur={() => setTimeout(() => { setOpen(false); if (!q) setMobileOpen?.(false); }, 160)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((x) => Math.min(results.length - 1, x + 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setSel((x) => Math.max(0, x - 1)); }
          if (e.key === 'Enter' && results[sel]) pick(results[sel]);
          if (e.key === 'Escape') close();
        }}
        placeholder="Search client, no., phone, quote, invoice, gallery code…" aria-label="Search everything" />
      <kbd className="gs-kbd">Ctrl K</kbd>
      <button className="icon-btn gs-close" onMouseDown={(e) => { e.preventDefault(); close(); }} aria-label="Close search">✕</button>
      {open && q.trim().length >= 2 && (
        <ul className="find-res gs-res">
          {loading ? <li className="muted small">Searching…</li> : results.length === 0 ? <li className="muted small">No match for “{q.trim()}”</li> : results.map((r, i) => (
            <li key={r.k} className={i === sel ? 'sel' : ''} onMouseDown={() => pick(r)} onMouseEnter={() => setSel(i)}>
              <span className="find-k">{r.kind}</span>
              {r.thumb && <img className="gs-thumb" src={r.thumb} alt="" />}
              <div><b>{r.title}</b><div className="muted small">{r.sub}</div></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------- + New ---------- */
export function NewMenu({ user }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(null);
  const has = (...r) => hasAny(user, ...r);
  const options = [
    has('sales') && { k: 'enquiry', icon: 'enquiries', label: 'New enquiry / quotation', run: () => go('enquiries/new') },
    has('sales', 'service', 'accounts') && { k: 'client', icon: 'clients', label: 'New client' },
    has('accounts', 'sales', 'stores') && { k: 'payment', icon: 'billing', label: 'Record a payment' },
    has('accounts') && { k: 'invoice', icon: 'receipt', label: 'New invoice' },
    has('service') && { k: 'complaint', icon: 'alert', label: 'Log a complaint' },
    has('projects') && { k: 'diary', icon: 'diary', label: 'Site diary for an order' },
    { k: 'task', icon: 'tasks', label: 'New task for someone' },
    user.staffId && { k: 'leave', icon: 'leave', label: 'Apply for leave' },
  ].filter(Boolean);
  useEffect(() => {
    if (!open) return;
    const k = (e) => e.key === 'Escape' && setOpen(false);
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [open]);
  const choose = (o) => { setOpen(false); if (o.run) o.run(); else setForm(o.k); };
  const close = () => setForm(null);
  return (
    <div className="newmenu">
      <button className="btn tb-new" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu" aria-label="New"><span aria-hidden="true">+</span><span className="tb-new-l"> New</span></button>
      {open && <>
        <div className="pop-scrim" onClick={() => setOpen(false)} />
        <ul className="pop-menu" role="menu">
          {options.map((o) => <li key={o.k}><button role="menuitem" onClick={() => choose(o)}><span className="pm-ico"><Icon k={o.icon} size={18} /></span>{o.label}</button></li>)}
        </ul>
      </>}
      {form && createPortal(<div className="version-host">
        {form === 'client' && <ClientForm onClose={close} onSaved={(id) => id && go('clients/' + id)} />}
        {form === 'invoice' && <InvoiceForm onClose={close} onSaved={(id) => go('billing/invoices/' + id)} />}
        {form === 'complaint' && <ComplaintForm onClose={close} />}
        {form === 'task' && <TaskForm user={user} onClose={close} />}
        {form === 'leave' && <MyLeave user={user} onClose={close} />}
        {(form === 'payment' || form === 'diary') && <PickOrder kind={form} onClose={close} />}
      </div>, document.body)}
    </div>
  );
}

function PickOrder({ kind, onClose }) {
  const orders = useCol('projects', [['status', '==', 'Order']]);
  const [id, setId] = useState('');
  const [go2, setGo2] = useState(false);
  const p = orders.find((x) => x.id === id);
  if (go2 && p) return kind === 'payment' ? <PaymentForm project={p} onClose={onClose} /> : <DiaryForm p={p} onClose={onClose} />;
  const list = [...orders].sort((a, b) => (a.clientName || '').localeCompare(b.clientName || ''));
  return (
    <Modal title={kind === 'payment' ? 'Record a payment — which order?' : 'Site diary — which order?'} onClose={onClose}
      footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={!p} onClick={() => setGo2(true)}>Next</button></>}>
      <Field label="Order">
        <Select value={id} onChange={(e) => setId(e.target.value)} placeholder="— Choose the client / order —"
          options={list.map((o) => ({ value: o.id, label: `${o.clientName} — ${o.code || o.title || ''}` }))} />
      </Field>
      {kind === 'payment' && <p className="muted small">For a payment against an invoice with no order, open the invoice in Billing and press “Record payment”.</p>}
    </Modal>
  );
}

/* ---------- notifications bell ---------- */
const readSeen = () => { try { return JSON.parse(localStorage.getItem('dc_bell_seen') || '[]'); } catch { return []; } };
export function Bell() {
  const items = useMyDay();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(readSeen);
  const unseen = items.filter((x) => !seen.includes(x.k));
  const markAll = () => {
    const n = [...new Set([...seen, ...items.map((x) => x.k)])].slice(-600);
    setSeen(n); try { localStorage.setItem('dc_bell_seen', JSON.stringify(n)); } catch { /* ignore */ }
  };
  const toggle = () => { if (open) markAll(); setOpen(!open); };
  const close = () => { markAll(); setOpen(false); };
  return (
    <div className="bell">
      <button className="icon-btn bell-btn" onClick={toggle} aria-label={`Notifications${unseen.length ? ', ' + unseen.length + ' new' : ''}`} aria-expanded={open}>
        <Icon k="bell" size={21} />{unseen.length > 0 && <span className="bell-n">{unseen.length > 99 ? '99+' : unseen.length}</span>}
      </button>
      {open && <>
        <div className="pop-scrim" onClick={close} />
        <div className="pop-menu bell-pop" role="dialog" aria-label="Notifications">
          <div className="bell-head"><b>Waiting for you</b><span className="muted small">{items.length ? `${items.length} item${items.length > 1 ? 's' : ''}` : ''}</span></div>
          {items.length === 0 ? <div className="empty">You're all caught up</div> : (
            <ul className="attention myday-list">
              {items.slice(0, 40).map((a) => (
                <li key={a.k} className={seen.includes(a.k) ? '' : 'unseen'} onClick={() => { close(); go(a.go); }}>
                  <span className={'md-dot ' + a.tone} aria-hidden="true" />
                  <span className="md-body"><span className={'md-tag ' + a.tone}>{a.tag}</span><span className="md-text">{a.text}</span></span>
                </li>
              ))}
            </ul>
          )}
          <div className="bell-foot"><button className="link" onClick={() => { close(); go('dashboard'); }}>Open My day</button></div>
        </div>
      </>}
    </div>
  );
}
