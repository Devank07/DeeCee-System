import { LiftPublic } from './pages/Lifts';
import { RatePublic } from './pages/Ratings';
import { SyncBar } from './sync';
import { TextSizeSwitch } from './textSize';
import { OfficeSync } from './clientRef';
import ErrorBoundary from './ErrorBoundary';
import { t } from './i18n';
import Tasks, { useTaskBadge, LeaveButton, RepeatRunner, TicketNumberSync } from './pages/Team';
import { OrderCodeSync } from './clientRef';
import { MyDayProvider, SideNav, TopBar, PhoneNav, phoneTabsFor, OfficeBoot } from './shell';
import { NavIcon, Icon } from './icons';
import { VersionTag, UpdateBanner } from './version';
import React, { useEffect, useRef, useState, Suspense, lazy } from 'react';
import { initBackend, backend, DEMO, setMe, getOne, setQuiet } from './data';
import { DeviceWatch } from './devices';
import { NAV, ROLES, OFFICE_ROLES } from './constants';
import { useRoute, go, Toaster, useSettings, act, useCol, logoUrl, dropLiveCache } from './ui';
import { openTasks } from './workflow';
import { rolesOf, hasAny, isAdminU, isOfficeU, isClientU, techOnly, roleLabel } from './roles';
import { toLoginId, phoneLoginEmail, waLink, loginLabel } from './utils';
import { COMPANY_DEFAULTS } from './proposal';
import { InstallButton, OfflineBanner } from './pwa';
import { REQ_TYPES } from './pages/ClientRequests';
import { loadPrefs, pref } from './prefs';

// Pages load on demand so the app opens faster on a phone. After start-up, all pages are fetched quietly in the
// background so they are cached for offline use on site. If a new deploy removed an old page file, reload once.
const LOADERS = {
  Dashboard: () => import('./pages/Dashboard'),
  Clients: () => import('./pages/Clients'),
  Enquiries: () => import('./pages/Enquiries'),
  Orders: () => import('./pages/Orders'),
  Drawings: () => import('./pages/Drawings'),
  LiveBoard: () => import('./pages/LiveBoard'),
  Billing: () => import('./pages/Billing'),
  Service: () => import('./pages/Service'),
  Inventory: () => import('./pages/Inventory'),
  Staff: () => import('./pages/Staff'),
  FieldApp: () => import('./pages/FieldApp'),
  Portal: () => import('./pages/Portal'),
  Reports: () => import('./pages/Reports'),
  Audit: () => import('./pages/Audit'),
  Settings: () => import('./pages/Settings'),
  Gallery: () => import('./pages/Gallery'),
  MySettings: () => import('./pages/MySettings'),
  Calendar: () => import('./pages/Calendar'),
};
const lazyPage = (key) => lazy(() => LOADERS[key]().catch((e) => {
  try { if (!sessionStorage.getItem('dc_chunk_reload')) { sessionStorage.setItem('dc_chunk_reload', '1'); location.reload(); return new Promise(() => {}); } } catch { /* ignore */ }
  throw e;
}).then((m) => { try { sessionStorage.removeItem('dc_chunk_reload'); } catch { /* ignore */ } return m; }));
const Dashboard = lazyPage('Dashboard'), Clients = lazyPage('Clients'), Enquiries = lazyPage('Enquiries'), Orders = lazyPage('Orders'), Drawings = lazyPage('Drawings'),
  LiveBoard = lazyPage('LiveBoard'), Billing = lazyPage('Billing'), Service = lazyPage('Service'), Inventory = lazyPage('Inventory'), Staff = lazyPage('Staff'),
  FieldApp = lazyPage('FieldApp'), Portal = lazyPage('Portal'), Reports = lazyPage('Reports'), Audit = lazyPage('Audit'), Settings = lazyPage('Settings'),
  Gallery = lazyPage('Gallery'), MySettings = lazyPage('MySettings'), Calendar = lazyPage('Calendar');
function warmPages() {
  if (!navigator.onLine) return;
  const keys = Object.keys(LOADERS); let i = 0;
  const next = () => { if (i >= keys.length) return; LOADERS[keys[i++]]().catch(() => {}).finally(() => setTimeout(next, 150)); };
  setTimeout(next, 4000);
}
const PageWait = () => <div className="page-wait" role="status" aria-live="polite"><span className="spinner sm" /> Loading…</div>;

const PAGES = { dashboard: Dashboard, reports: Reports, calendar: Calendar, tasks: Tasks, clients: Clients, enquiries: Enquiries, orders: Orders, drawings: Drawings, live: LiveBoard, billing: Billing, service: Service, inventory: Inventory, staff: Staff, tech: FieldApp, audit: Audit, settings: Settings, gallery: Gallery, me: MySettings };

export default function App() {
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState(null);
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    let unsub;
    initBackend()
      .then((b) => { setReady(true); let last; unsub = b.onAuth((u) => { if ((u?.id || null) !== last) { dropLiveCache(); last = u?.id || null; } setMe(u); loadPrefs(u); setUser(u); }); })
      .catch((e) => setErr(e.message));
    return () => unsub?.();
  }, []);
  useEffect(() => { if (user) warmPages(); }, [!!user]); // eslint-disable-line react-hooks/exhaustive-deps
  // one-time: records where a company was typed now show the company name (Admin's login does it once)
  useEffect(() => {
    if (!user || !isAdminU(user)) return;
    try { if (localStorage.getItem('dc_coname_v1')) return; } catch { return; }
    const tm = setTimeout(() => import('./clientName').then((m) => m.fixCompanyNames()).then(() => { try { localStorage.setItem('dc_coname_v1', '1'); } catch { /* ignore */ } }).catch(() => {}), 6000);
    return () => clearTimeout(tm);
  }, [!!user]); // eslint-disable-line react-hooks/exhaustive-deps
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const h = () => setHash(location.hash); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);
  if (err) return <div className="center-screen"><div className="card card-body">Could not start: {err}</div></div>;
  // QR sticker page: anyone can open it without logging in
  const liftTag = /^#\/lift\/([a-z0-9]{6,20})/.exec(hash)?.[1];
  if (liftTag && ready) return <><LiftPublic tag={liftTag} /><Toaster /></>;
  // rating link sent to a client: no login
  const rateTag = /^#\/rate\/([a-z0-9]{8,20})/.exec(hash)?.[1];
  if (rateTag && ready) return <><RatePublic tag={rateTag} /><Toaster /></>;
  if (!ready || user === undefined) return <div className="center-screen"><div className="spinner" /></div>;
  return (
    <>
      {!user ? <Login /> : user.noProfile ? <NoProfile user={user} /> : user.active === false ? <Disabled /> : isClientU(user) ? <ErrorBoundary><Suspense fallback={<PageWait />}><Portal user={user} /></Suspense></ErrorBoundary> : !rolesOf(user).some((r) => ROLES[r]) ? <Disabled msg="Your login has an unknown role. Ask the Admin to set it in Settings → Users." /> : <Shell user={user} />}
      <OfflineBanner />
      <UpdateBanner />
      <Toaster />
    </>
  );
}

function useBadges(user) {
  const office = isOfficeU(user);
  const orders = useCol('projects', [['status', '==', 'Order']], office);
  const enquiries = useCol('projects', [['status', '==', 'Enquiry']], hasAny(user, 'sales'));
  const today = new Date().toISOString().slice(0, 10);
  const reqs = useCol('clientRequests', [['status', '==', 'New']], office);
  const tasks = useTaskBadge(user, office);
  const leaves = useCol('leaves', [['status', '==', 'Pending']], hasAny(user, 'accounts'));
  return {
    tasks,
    staff: leaves.length,
    dashboard: reqs.filter((r) => hasAny(user, ...(REQ_TYPES[r.type] || REQ_TYPES.message).roles)).length,
    orders: orders.filter((p) => openTasks(p, rolesOf(user)).length).length,
    enquiries: enquiries.filter((p) => (p.enquiry?.followUpDate && p.enquiry.followUpDate <= today) || !p.quote?.items?.some((i) => Number(i.rate) > 0)).length,
  };
}

function Shell({ user }) {
  const [page, ...rest] = useRoute();
  const company = useSettings();
  const [menu, setMenu] = useState(false);
  const allowed = NAV.filter((n) => n.roles.some((r) => rolesOf(user).includes(r)) && (n.key !== 'inventory' || company.useStock));
  const start = user.prefs?.startPage;
  const home = techOnly(user) ? 'tech' : start && allowed.some((n) => n.key === start) ? start : 'dashboard';
  const current = allowed.find((n) => n.key === page) ? page : home;
  useEffect(() => { if (page !== current) go(current); }, [page, current]);
  useEffect(() => { setMenu(false); }, [page, rest[0]]);
  const badges = useBadges(user);
  const Page = PAGES[current];
  const tech = techOnly(user);
  return (
    <MyDayProvider user={user}>
    <div className={'shell' + (tech ? ' tech-shell' : '')}>
      <DeviceWatch user={user} save={(patch) => setQuiet('users', user.id, patch)} logout={() => { try { localStorage.removeItem('dc_signed_in_' + user.id); } catch { /* ignore */ } backend().logout(); }} />
      <button type="button" className="skip-link" onClick={() => document.getElementById('main-content')?.focus()}>{t('Skip to content')}</button>
      {!tech && (
        <aside className={'sidebar' + (menu ? ' open' : '')}>
          <div className="brand"><img src={logoUrl} alt="Dee Cee Elevators" className="brand-logo" /><div><b>Dee Cee Elevators</b><span>Company OS</span></div></div>
          <DrawerUser user={user} onClose={() => setMenu(false)} />
          <OrderCodeSync user={user} />
          <RepeatRunner user={user} />
          <TicketNumberSync user={user} />
          <OfficeBoot user={user} />
          <OfficeSync user={user} />
          <div className="drawer-sub">Other pages</div>
          <SideNav allowed={allowed} current={current} badges={badges} phoneTabs={phoneTabsFor(user, allowed)} />
          <UserBox user={user} />
        </aside>
      )}
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}
      <main className="main" id="main-content" tabIndex={-1}>
        <SyncBar />
        {!tech && <TopBar user={user} title={allowed.find((n) => n.key === current)?.label} onMenu={() => setMenu(true)} />}
        {DEMO && <div className="demo-banner">Demo mode — sample data saved only in this browser.</div>}
        {hasAny(user, 'service') && <ComplaintAlerts />}
        <ErrorBoundary key={current}><Suspense fallback={<PageWait />}><Page user={user} params={rest} /></Suspense></ErrorBoundary>
      </main>
      {!tech && <PhoneNav user={user} allowed={allowed} current={current} badges={badges} onMenu={() => setMenu(true)} />}
    </div>
    </MyDayProvider>
  );
}

/* New complaints (e.g. from the client portal) pop up for Admin & Service, with a sound and a desktop notification. */
function ComplaintAlerts() {
  const open = useCol('complaints', [['status', '==', 'Open']]);
  const read = () => { try { return JSON.parse(localStorage.getItem('dc_seen_cmp') || '[]'); } catch { return []; } };
  const [seen, setSeen] = useState(read);
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
  const prev = useRef(null);
  const fresh = open.filter((c) => !seen.includes(c.id)).sort((a, b) => b.reportedAt - a.reportedAt);
  const ids = fresh.map((c) => c.id).join(',');
  useEffect(() => {
    document.title = (fresh.length ? `(${fresh.length}) ` : '') + 'DeeCee ERP';
    if (prev.current !== null) {
      const brandNew = fresh.filter((c) => !prev.current.includes(c.id));
      if (brandNew.length) {
        if (pref('alertSound', true)) beep(brandNew.some((c) => c.priority?.startsWith('Critical')));
        if (perm === 'granted') brandNew.forEach((c) => { try { new Notification('New lift complaint — ' + c.clientName, { body: `${c.priority}: ${c.issue}` }); } catch { /* ignore */ } });
      }
    }
    prev.current = fresh.map((c) => c.id);
  }, [ids]);
  const dismiss = (id) => { const s = [...seen, id]; setSeen(s); try { localStorage.setItem('dc_seen_cmp', JSON.stringify(s.slice(-300))); } catch { /* ignore */ } };
  // a small pop-up instead of a bar over every page: "Later" hides it for this visit (it stays in the bell and My day);
  // ordinary complaints tuck away by themselves after 15 seconds, critical ones stay until opened
  const [later, setLater] = useState(() => { try { return JSON.parse(sessionStorage.getItem('dc_later_cmp') || '[]'); } catch { return []; } });
  const snooze = (id) => { const l = [...later, id]; setLater(l); try { sessionStorage.setItem('dc_later_cmp', JSON.stringify(l)); } catch { /* ignore */ } };
  const shown = fresh.filter((x) => !later.includes(x.id));
  const top = shown[0];
  useEffect(() => {
    if (!top || top.priority?.startsWith('Critical')) return undefined;
    const tm = setTimeout(() => snooze(top.id), 15000);
    return () => clearTimeout(tm);
  }, [top?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!top || pref('alertBar', true) === false) return null;
  const c = top;
  return (
    <div className={'alert-bar alert-pop' + (c.priority?.startsWith('Critical') ? ' critical' : '')} role="alert">
      <span className="alert-ico"><Icon k="alert" size={18} /></span>
      <span className="alert-text"><b>New complaint{shown.length > 1 ? ` (${shown.length})` : ''}:</b> {c.clientName} — {c.issue} <span className="muted-inv">· {c.priority}</span></span>
      <span className="row gap">
        {perm === 'default' && <button className="btn sm ghost-inv" onClick={() => Notification.requestPermission().then(setPerm)}>Turn on desktop alerts</button>}
        <button className="btn sm ghost-inv" onClick={() => { dismiss(c.id); go('service/complaints/' + c.id); }}>Open</button>
        <button className="btn sm ghost-inv" onClick={() => snooze(c.id)}>Later</button>
        <button className="btn sm ghost-inv" onClick={() => dismiss(c.id)} aria-label="Dismiss — I have seen it">✕</button>
      </span>
    </div>
  );
}
function beep(urgent) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const times = urgent ? [0, 0.25, 0.5] : [0];
    times.forEach((t) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = urgent ? 880 : 660; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.15, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.22);
    });
  } catch { /* sound blocked until the user interacts with the page */ }
}

/* Phone menu: who is signed in, with Leave / Install / Sign out — the main pages are in the bottom bar */
function DrawerUser({ user, onClose }) {
  return (
    <div className="drawer-user">
      <div className="du-top">
        <div className="avatar big">{(user.name || user.email || '?').slice(0, 1).toUpperCase()}</div>
        <div className="du-text"><b>{user.name || user.email}</b><span>{roleLabel(user)}</span><span className="du-mail">{loginLabel(user.email)}</span></div>
        <button className="icon-btn du-x" onClick={onClose} aria-label="Close menu">✕</button>
      </div>
      <TextSizeSwitch label="Text size" />
      <div className="du-btns">
        <LeaveButton user={user} className="btn ghost" />
        <InstallButton className="btn ghost" />
        <button className="btn ghost du-out" onClick={() => backend().logout()}><NavIcon k="logout" size={18} /> {t('Sign out')}</button>
      </div>
      <div className="du-ver">Dee Cee Elevators · Company OS · <VersionTag /></div>
    </div>
  );
}

export function UserBox({ user, compact }) {
  return (
    <div className={'userbox' + (compact ? ' compact' : '')}>
      <div className="avatar">{user.photo ? <img src={user.photo} alt="" /> : (user.name || user.email || '?').slice(0, 1).toUpperCase()}</div>
      <div className="ub-text"><b>{user.name || user.email}</b><span>{t(roleLabel(user))} · <VersionTag /></span></div>
      <div className="row gap ub-btns">{isOfficeU(user) && <button className="btn ghost sm" onClick={() => go('me')}>My settings</button>}<LeaveButton user={user} /><button className="btn ghost sm" onClick={() => backend().logout()}>{t('Sign out')}</button></div>
      {!compact && <InstallButton className="btn ghost sm ub-install" />}
      {!compact && <TextSizeSwitch label="Text size" />}
    </div>
  );
}

const DEMO_ACCOUNTS = [
  ['admin@deecee.demo', 'Owner / Admin', 'Sees everything'],
  ['sales@deecee.demo', 'Sales', 'New clients, quotations, confirm orders'],
  ['stores@deecee.demo', 'Material & Dispatch', 'Confirm advance, dispatch'],
  ['drawing@deecee.demo', 'Drawing team', 'Upload drawings'],
  ['projects@deecee.demo', 'Installation manager', 'Site readiness, teams, handover'],
  ['tech@deecee.demo', 'Installation technician', 'Team A phone app'],
  ['servicetech@deecee.demo', 'Service technician', 'Service team phone app'],
  ['service@deecee.demo', 'Service & AMC', 'Complaints, AMC'],
  ['accounts@deecee.demo', 'Accounts', 'Invoices & payments'],
  ['client@deecee.demo', 'Client portal', 'What a customer sees'],
];

function Login() {
  const [who, setWho] = useState(() => (/client|portal/i.test(location.hash + location.search) ? 'client' : 'staff'));
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [mode, setMode] = useState('login'); // login | reset
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const client = who === 'client';
  const office = COMPANY_DEFAULTS.phone || '';
  const switchTo = (w) => { setWho(w); setMode('login'); setMsg(''); setId(''); setPw(''); setShow(false); };
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    try {
      if (mode === 'login') {
        if (client && !phoneLoginEmail(id) && !id.includes('@')) throw new Error('Enter your 10-digit mobile number');
        await backend().login(toLoginId(id), pw);
      } else {
        await backend().resetPassword(id.trim());
        setMsg('If this email has a login, a password reset link has been sent to it. Check your inbox (and spam).');
      }
    } catch (e2) { setMsg(prettyAuthError(e2)); }
    setBusy(false);
  };
  return (
    <main className="login">
      <div className="login-card">
        <div className="brand big"><img src={logoUrl} alt="Dee Cee Elevators" className="brand-logo" /><div><b>Dee Cee Elevators</b><span>{client ? 'Client portal' : 'Company OS'}</span></div></div>
        {DEMO && (
          <div className="demo-pick">
            <p className="muted">Demo mode — tap an account to explore that team's view:</p>
            <div className="demo-grid">
              {DEMO_ACCOUNTS.map(([em, t, s]) => (
                <button key={em} className="demo-btn" onClick={() => backend().login(em, 'demo123').catch((x) => setMsg(x.message))}><b>{t}</b><span>{s}</span></button>
              ))}
            </div>
            <div className="divider"><span>or sign in</span></div>
          </div>
        )}
        <h1 className="login-h">{mode === 'reset' ? 'Reset your password' : client ? 'Client login' : 'Staff sign in'}</h1>
        {client && mode === 'login' && <p className="muted small login-sub">Track your lift — progress, drawings, invoices and payments. Use the mobile number and password we sent you on WhatsApp.</p>}

        {client && mode === 'reset' ? (
          <div className="stack">
            <p className="muted">For your security, client passwords are reset by our team. Message us and we'll send your login again on WhatsApp.</p>
            {office && <a className="btn wide wa-btn" href={waLink(office, 'Hello Dee Cee Elevators, I need my client portal login / password again. My mobile number: ')} target="_blank" rel="noreferrer">Ask on WhatsApp</a>}
            {office && <a className="btn ghost wide" href={'tel:' + office}>Call {office}</a>}
          </div>
        ) : (
          <form onSubmit={submit} className="stack">
            <label className="login-field">
              <span>{client ? 'Mobile number' : 'Email'}</span>
              <input type={client ? 'tel' : 'text'} inputMode={client ? 'tel' : 'email'} required value={id} onChange={(e) => setId(e.target.value)}
                autoComplete="username" placeholder={client ? '10-digit mobile number' : 'Your work email'} />
            </label>
            {mode === 'login' && (
              <label className="login-field">
                <span>Password</span>
                <div className="pw-wrap">
                  <input type={show ? 'text' : 'password'} required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" minLength={6} placeholder="Password" />
                  <button type="button" className="pw-eye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
                </div>
              </label>
            )}
            <button className="btn wide big-login" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Send reset link'}</button>
            {msg && <div className="form-msg">{msg}</div>}
          </form>
        )}

        <div className="login-links">
          {mode === 'login' ? <button className="link" onClick={() => { setMode('reset'); setMsg(''); }}>Forgot password?</button>
            : <button className="link" onClick={() => { setMode('login'); setMsg(''); }}>← Back to log in</button>}
        </div>

        <div className="login-switch">
          {client
            ? <button className="btn ghost wide" onClick={() => switchTo('staff')}>Dee Cee staff? Staff sign in</button>
            : <button className="btn ghost wide client-btn" onClick={() => switchTo('client')}><Icon k="user" /> Client login</button>}
        </div>
        <div className="login-ver"><VersionTag /></div>
      </div>
    </main>
  );
}

function prettyAuthError(e) {
  const c = e.code || '';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return 'Login details or password are incorrect. Check and try again.';
  if (c.includes('invalid-email')) return 'Enter a valid email address.';
  if (c.includes('missing-email')) return 'Enter your email first.';
  if (c.includes('email-already-in-use')) return 'That email already has an account — sign in instead.';
  if (c.includes('too-many-requests')) return 'Too many attempts. Try again in a few minutes.';
  if (c.includes('network')) return 'No internet connection.';
  return e.message;
}

function NoProfile({ user }) {
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const [setupDone, setSetupDone] = useState(null);
  useEffect(() => { getOne('meta', 'setup').then((d) => setSetupDone(!!d)).catch(() => setSetupDone(false)); }, []);
  if (setupDone) return <Disabled msg={`Signed in as ${user.email}, but this login has no access to Dee Cee Elevators. If you think this is a mistake, ask the Admin to give you access.`} />;
  const setup = async () => {
    try { await act(() => backend().bootstrapAdmin(name || 'Owner'), 'You are now the Admin'); } catch { setMsg('Setup is already done for this company. Ask the Admin to give your email access in Settings → Users.'); }
  };
  return (
    <div className="login"><div className="login-card stack">
      <h2>Almost there</h2>
      <p className="muted">Signed in as <b>{user.email}</b>, but this login has no access yet.</p>
      <p className="muted">If you are the owner setting up the system for the first time, claim the Admin role below. Otherwise, ask your Admin to create your login from Settings → Users.</p>
      <input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
      <button className="btn wide" onClick={setup}>Set up as Admin (first time only)</button>
      {msg && <div className="form-msg">{msg}</div>}
      <button className="link" onClick={() => backend().logout()}>Sign out</button>
    </div></div>
  );
}
function Disabled({ msg }) {
  return <div className="login"><div className="login-card stack"><h2>No access</h2><p className="muted">{msg || 'This account is disabled. Please contact your administrator.'}</p><button className="btn" onClick={() => backend().logout()}>{t('Sign out')}</button></div></div>;
}
