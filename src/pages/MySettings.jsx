import { phoneTabsFor } from '../shell';
import React, { useEffect, useState } from 'react';
import { backend, updateDoc, setQuiet, queryOnce, audit, DEMO, addDoc } from '../data';
import { useDoc, PageHeader, Card, Field, act, useSettings, Modal, Badge, Note } from '../ui';
import { compressImage, fmtDateTime, toLoginId, phoneLoginEmail, PHONE_LOGIN_DOMAIN, today } from '../utils';
import { WA_TEMPLATES } from '../prefs';
import { deviceId, markSignedIn } from '../devices';
import { NAV } from '../constants';
import { rolesOf, roleLabel, hasAny, techOnly, isAdminU } from '../roles';
import { loginLabel } from '../utils';
import { TextSizeSwitch } from '../textSize';
import { getPrefs, onPrefs, savePrefs } from '../prefs';
import { useOfficeView, setOfficeView } from '../office';

/* ================= MY SETTINGS =================
   Each person's own settings. Saved on their login, so they follow them to every phone and computer. */

const MYDAY_AREAS = ['My tasks', 'Sales', 'Orders', 'Clients', 'Money', 'Material', 'Service', 'Team', 'Admin'];
const TPL_EXAMPLE = {
  quote: 'Dear {client}, thank you for your enquiry. Please find our proposal {ref} for {lift} — {amount}. — {me}, {company}',
  followup: 'Namaste {client} ji, {me} from {company}. Just checking if you had a look at our proposal {ref}?',
  payment: 'Dear {client}, a gentle reminder that {amount} is due on {due} against invoice {invoice}. Thank you — {company}',
};

function usePrefs() {
  const [p, setP] = useState(getPrefs());
  useEffect(() => onPrefs((x) => setP({ ...x })), []);
  return p;
}

export default function MySettings({ user }) {
  const p = usePrefs();
  const company = useSettings();
  const staff = useDoc('staff', user.staffId || null);
  const ov = useOfficeView();
  const pages = NAV.filter((n) => n.key !== 'me' && n.roles.some((r) => rolesOf(user).includes(r)) && (n.key !== 'inventory' || company.useStock));
  const save = (patch, msg = 'Saved') => act(() => savePrefs(patch), msg);
  const alerts = hasAny(user, 'service');
  return (
    <div className="page narrow">
      <PageHeader title="My settings" sub="Your own settings — they follow your login to every phone and computer" />

      <Card title="My details">
        <div className="me-head">
          <MyPhoto user={user} staff={staff} />
          <dl className="dl">
            <dt>Role</dt><dd>{roleLabel(user)}</dd>
            <dt>Signs in with</dt><dd>{loginLabel(user.email)} <ChangeLoginButton user={user} /></dd>
            {(user.officeLock || staff?.office) && <><dt>Office</dt><dd>{user.officeLock ? 'Only ' + user.officeLock : staff.office}</dd></>}
          </dl>
        </div>
        <MyStaffDetails user={user} staff={staff} />
      </Card>

      <Card title="Screen">
        <div className="form-grid">
          <Field label="Text size" hint="Large text for easier reading. Printing always uses the normal size."><TextSizeSwitch label="" /></Field>
          <Field label="Open this page after signing in">
            <select value={p.startPage || ''} onChange={(e) => save({ startPage: e.target.value || null })}>
              <option value="">{techOnly(user) ? 'Field app' : 'Dashboard / My day'} (normal)</option>
              {pages.map((n) => <option key={n.key} value={n.key}>{n.label}</option>)}
            </select>
          </Field>
          <Field label="Phone bottom bar" span={2} hint="The four pages at the bottom of your phone screen. Everything else is under More.">
            <PhoneTabsPick user={user} pages={pages} value={p.phoneTabs} onChange={(v) => save({ phoneTabs: v })} />
          </Field>
          {ov.multi && <Field label="Office shown" hint="Which office's lists open first. You can still switch at the top.">
            <select value={ov.view} onChange={(e) => { setOfficeView(e.target.value); save({ officeView: e.target.value }); }}>
              <option value="all">All offices</option>
              {ov.names.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </Field>}
        </div>
      </Card>

      <Card title="My day">
        <p className="muted small">Untick what you don't want to see on My day and in the bell.</p>
        <div className="chk-grid">
          {MYDAY_AREAS.map((a) => <label key={a} className="check"><input type="checkbox" checked={!(p.mydayHide || []).includes(a)} onChange={(e) => save({ mydayHide: e.target.checked ? (p.mydayHide || []).filter((x) => x !== a) : [...(p.mydayHide || []), a] })} /> {a}</label>)}
        </div>
        <div className="form-grid" style={{ marginTop: 10 }}>
          <Field label="“Remind me” alert" hint="When the phone calendar reminder goes off">
            <select value={p.remindMins ?? 30} onChange={(e) => save({ remindMins: Number(e.target.value) })}>{[10, 15, 30, 60, 120].map((m) => <option key={m} value={m}>{m < 60 ? m + ' minutes' : m / 60 + ' hour' + (m > 60 ? 's' : '')} before</option>)}</select>
          </Field>
          {pages.some((n) => n.key === 'orders') && <Field label="Orders list opens on">
            <select value={p.ordersTab || ''} onChange={(e) => save({ ordersTab: e.target.value || null })}><option value="">Normal</option><option value="mine">My work</option><option value="Active">Active</option><option value="all">All</option></select>
          </Field>}
        </div>
      </Card>

      <Card title="WhatsApp">
        <Field label="My sign-off" hint="Added at the end of every WhatsApp message you send from the system — quotations, invoices, reminders. Leave empty for none.">
          <textarea rows={2} defaultValue={p.waSign || ''} placeholder={'Regards,\n' + (user.name || 'Your name') + ', Dee Cee Elevators · ' + (staff?.phone || '98xxxxxxxx')}
            onBlur={(e) => { if ((e.target.value || '').trim() !== (p.waSign || '')) save({ waSign: e.target.value.trim() }, e.target.value.trim() ? 'Sign-off saved' : 'Sign-off removed'); }} />
        </Field>
        <h4 className="section-title">My own message wording</h4>
        <p className="muted small">Leave empty to use the standard message. Words in {'{ }'} are filled in for you.</p>
        {WA_TEMPLATES.map((t) => (
          <Field key={t.k} label={t.label} hint={'Can use: ' + t.vars}>
            <textarea rows={3} defaultValue={p.waTpl?.[t.k] || ''} placeholder={TPL_EXAMPLE[t.k]}
              onBlur={(e) => { const v = e.target.value.trim(); if (v !== (p.waTpl?.[t.k] || '')) save({ waTpl: { ...(p.waTpl || {}), [t.k]: v } }, v ? 'Message saved' : 'Back to the standard message'); }} />
          </Field>
        ))}
      </Card>

      {alerts && <Card title="New complaint alerts">
        <label className="check"><input type="checkbox" checked={p.alertBar !== false} onChange={(e) => save({ alertBar: e.target.checked })} /> Show the red banner at the top when a new complaint comes in</label>
        <label className="check"><input type="checkbox" checked={p.alertSound !== false} disabled={p.alertBar === false} onChange={(e) => save({ alertSound: e.target.checked })} /> Play a sound with it</label>
        <DesktopAlerts />
      </Card>}

      <Card title="Password"><ChangePassword user={user} /></Card>
      <Card title="Signed in on"><Devices user={user} /></Card>
    </div>
  );
}

// name, phone, email, address, emergency contact and quotation sign-off — on the login and the staff record together
function MyStaffDetails({ user, staff }) {
  const init = { name: user.name || staff?.name || '', phone: staff?.phone || '', email: staff?.email || '', address: staff?.address || '', emergencyContact: staff?.emergencyContact || '', quoteSignature: staff?.quoteSignature || '' };
  const [f, setF] = useState(init);
  useEffect(() => { setF(init); }, [staff?.id, user.name]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const sales = hasAny(user, 'sales');
  const changed = Object.keys(f).some((k) => f[k] !== init[k]);
  const saveAll = () => act(async () => {
    if (!f.name.trim()) throw new Error('Your name cannot be empty');
    if (f.name.trim() !== (user.name || '')) await setQuiet('users', user.id, { name: f.name.trim() });
    if (staff) {
      const patch = { name: f.name.trim(), phone: f.phone.trim(), email: f.email.trim(), address: f.address.trim(), emergencyContact: f.emergencyContact.trim(), ...(sales ? { quoteSignature: f.quoteSignature } : {}) };
      await updateDoc('staff', staff.id, patch, f.name.trim());
    }
    if (f.name.trim() !== init.name) await audit('Changed own name', 'users', user.id, `${init.name} → ${f.name.trim()}`);
  }, 'Saved');
  return (
    <div className="form-grid" style={{ marginTop: 12 }}>
      <Field label="My name"><input value={f.name} onChange={set('name')} /></Field>
      {!staff && isAdminU(user) && <AddMeAsStaff user={user} />}
      {staff ? <>
        <Field label="My mobile" hint="Shown to clients in their portal and used for your day list"><input inputMode="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="My email"><input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="My address"><input value={f.address} onChange={set('address')} /></Field>
        <Field label="Emergency contact" span={2}><input value={f.emergencyContact} onChange={set('emergencyContact')} placeholder="Name and phone of a family member" /></Field>
        {sales && <Field label="My quotation sign-off (page 1)" span={2} hint="One line per row. The first line (name) prints in bold. If you change your name, change it here too."><textarea rows={5} value={f.quoteSignature} onChange={set('quoteSignature')} /></Field>}
      </> : <p className="muted small" style={{ gridColumn: '1 / -1' }}>Your login is not linked to a staff record — ask the Admin to link it to add your mobile, email and address.</p>}
      {changed && <div><button className="btn" onClick={saveAll}>Save my details</button></div>}
      <p className="muted small" style={{ gridColumn: '1 / -1' }}>Old quotations, tickets and history keep the name they were made with. Salary and bank details are kept by Accounts.</p>
    </div>
  );
}

// small round photo — shown on your avatar and to clients in their portal ("Your Dee Cee team")
function MyPhoto({ user, staff }) {
  const photo = user.photo || staff?.photo;
  const pick = (file) => act(async () => {
    if (!file) return;
    const url = await compressImage(file, 200, 0.7);
    await setQuiet('users', user.id, { photo: url });
    if (staff) await updateDoc('staff', staff.id, { photo: url }, staff.name);
  }, 'Photo saved');
  const remove = () => act(async () => { await setQuiet('users', user.id, { photo: null }); if (staff) await updateDoc('staff', staff.id, { photo: null }, staff.name); }, 'Photo removed');
  return (
    <div className="me-photo">
      {photo ? <img src={photo} alt="" /> : <span className="avatar big">{(user.name || user.email || '?').slice(0, 1).toUpperCase()}</span>}
      <label className="btn ghost sm">{photo ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} /></label>
      {photo && <button className="btn ghost sm" onClick={remove}>Remove</button>}
    </div>
  );
}

function DesktopAlerts() {
  const has = typeof Notification !== 'undefined';
  const [perm, setPerm] = useState(has ? Notification.permission : 'unsupported');
  if (!has) return <p className="muted small">This browser cannot show desktop alerts.</p>;
  if (perm === 'granted') return <p className="muted small">Desktop alerts are on for this browser.</p>;
  if (perm === 'denied') return <p className="muted small">Desktop alerts are blocked in this browser — allow notifications for this site in the browser settings.</p>;
  return <button className="btn ghost sm" onClick={() => Notification.requestPermission().then(setPerm)}>Turn on desktop alerts on this computer</button>;
}

function ChangePassword({ user }) {
  const [f, setF] = useState({ cur: '', a: '', b: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const go = () => act(async () => {
    if (!f.cur) throw new Error('Enter your current password');
    if (f.a.length < 6) throw new Error('The new password needs at least 6 characters');
    if (f.a !== f.b) throw new Error('The two new passwords are not the same');
    await backend().changePassword(f.cur, f.a);
    setF({ cur: '', a: '', b: '' });
  }, 'Password changed — use the new one next time you sign in');
  return (
    <form className="form-grid" onSubmit={(e) => { e.preventDefault(); go(); }}>
      <Field label="Current password"><input type="password" autoComplete="current-password" value={f.cur} onChange={set('cur')} /></Field>
      <Field label="New password"><input type="password" autoComplete="new-password" value={f.a} onChange={set('a')} /></Field>
      <Field label="New password again"><input type="password" autoComplete="new-password" value={f.b} onChange={set('b')} /></Field>
      <div className="row gap wrap"><button className="btn" type="submit">Change password</button>
        {!DEMO && !String(user.email || '').endsWith('@' + PHONE_LOGIN_DOMAIN) && <button type="button" className="btn ghost" onClick={() => act(() => backend().resetPassword(user.email), 'A reset link was sent to ' + user.email)}>Forgot it? Email me a reset link</button>}
      </div>
      {String(user.email || '').endsWith('@' + PHONE_LOGIN_DOMAIN) && <p className="muted small" style={{ gridColumn: '1 / -1' }}>You sign in with your mobile number, so a reset link can't be emailed — if you forget your password, the Admin can set a new one.</p>}
    </form>
  );
}

// where this login is signed in; sign out everywhere else (lost phone, shared computer)
function Devices({ user }) {
  const me = deviceId();
  const list = Object.entries(user.devices || {}).sort((a, b) => (b[1].last || 0) - (a[1].last || 0));
  const out = (id, d) => user.signOutBefore && (d.at || 0) < user.signOutBefore && id !== me;
  const signOutOthers = () => act(async () => {
    const now = Date.now();
    markSignedIn(user.id, now + 1); // this device stays signed in
    await setQuiet('users', user.id, { signOutBefore: now });
  }, 'Other devices will be signed out as soon as they open the app');
  return (
    <>
      {list.length === 0 && <p className="muted small">No devices recorded yet.</p>}
      <div className="dev-list">
        {list.map(([id, d]) => (
          <div key={id} className="dev-row">
            <b>{d.name || 'Device'}</b> {id === me && <Badge tone="green">This device</Badge>} {out(id, d) && <Badge tone="grey">Signed out</Badge>}
            <div className="muted small">Last used {fmtDateTime(d.last)} · signed in {fmtDateTime(d.at)}</div>
          </div>
        ))}
      </div>
      <button className="btn ghost danger" style={{ marginTop: 10 }} onClick={signOutOthers}>Sign out of all other devices</button>
      <p className="muted small">Use this if a phone is lost or you signed in on someone else's computer. Change your password too if you think someone knows it.</p>
    </>
  );
}

// move my own login to a new email or mobile number (keeps password, access, tickets and history)
function ChangeLoginButton({ user }) {
  const [open, setOpen] = useState(false);
  return <>{' '}<button className="link small" onClick={() => setOpen(true)}>Change</button>{open && <ChangeLogin user={user} onClose={() => setOpen(false)} />}</>;
}
function ChangeLogin({ user, onClose }) {
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState('');
  const go = () => act(async () => {
    const v = id.trim();
    const newId = toLoginId(v).toLowerCase();
    if (!newId || (!v.includes('@') && !phoneLoginEmail(v))) throw new Error('Type a new email address or a 10-digit mobile number');
    if (v.includes('@') && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) throw new Error('Type a valid email address');
    if (newId === String(user.email || '').toLowerCase()) throw new Error('That is the same as now');
    if (!pw) throw new Error('Enter your password');
    setBusy('Making your new login…');
    const nid = await backend().moveOwnLogin(newId, pw);
    setBusy('Moving your tickets…');
    for (const [col, field] of [['tasks', 'byUid'], ['tasks', 'assigneeUid'], ['taskRepeats', 'byUid']]) {
      const rows = await queryOnce(col, [[field, '==', user.id]]).catch(() => []);
      for (const r of rows) await setQuiet(col, r.id, { [field]: nid }).catch(() => {});
    }
    try { audit('Changed own login', 'users', nid, `${user.email} → ${newId}`); } catch { /* ignore */ }
    await backend().finishOwnMove(nid);
    setBusy('');
    setTimeout(() => backend().logout(), 1800);
  }, 'Done — sign in again with your new ' + (id.includes('@') ? 'email' : 'mobile number')).catch(() => setBusy(''));
  return (
    <Modal title="Change how I sign in" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose} disabled={!!busy}>Cancel</button><button className="btn" onClick={go} disabled={!!busy}>{busy || 'Change'}</button></>}>
      <p className="small">Now you sign in with <b>{loginLabel(user.email)}</b>.</p>
      <div className="form-grid">
        <Field label="New email or mobile number *"><input value={id} onChange={(e) => setId(e.target.value)} placeholder="name@example.com or 98xxxxxxxx" autoFocus /></Field>
        <Field label="My password *" hint="Same password as now — it stays the same"><input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
      </div>
      <p className="muted small">You keep your name, access, staff record, tickets and diary. The old {String(user.email || '').includes(PHONE_LOGIN_DOMAIN) ? 'mobile number' : 'email'} stops working, and you will be signed out to sign in with the new one.</p>
    </Modal>
  );
}

// the owner / admin adds themselves to the staff list: a staff record linked to this login — the login keeps all its access
function AddMeAsStaff({ user }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: user.name || '', phone: '', email: String(user.email || '').includes('@phone.') ? '' : user.email || '', designation: 'Director', department: 'Management', office: '' });
  const offices = useOfficeView().names;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = () => act(async () => {
    if (!f.name.trim()) throw new Error('Enter your name');
    const { office, ...rest } = f;
    const id = await addDoc('staff', { ...rest, ...(office ? { office } : {}), name: f.name.trim(), level: 'Director', isTechnician: false, active: true, joiningDate: today() }, f.name.trim());
    await setQuiet('users', user.id, { staffId: id, name: f.name.trim() });
    try { audit('Added own staff record', 'staff', id, f.name.trim()); } catch { /* ignore */ }
    setOpen(false);
  }, 'You are on the staff list — your admin access is unchanged');
  if (!open) return <div style={{ gridColumn: '1 / -1' }}><Note tone="blue">You are not on the staff list yet. <button className="btn sm" onClick={() => setOpen(true)}>Add me as an employee</button></Note></div>;
  return (
    <div className="form-grid" style={{ gridColumn: '1 / -1' }}>
      <Field label="Name"><input value={f.name} onChange={set('name')} /></Field>
      <Field label="Designation"><input value={f.designation} onChange={set('designation')} /></Field>
      <Field label="Mobile"><input inputMode="tel" value={f.phone} onChange={set('phone')} /></Field>
      <Field label="Email"><input type="email" value={f.email} onChange={set('email')} /></Field>
      {offices.length > 1 && <Field label="Office"><select value={f.office} onChange={set('office')}><option value="">All offices</option>{offices.map((o) => <option key={o}>{o}</option>)}</select></Field>}
      <p className="muted small" style={{ gridColumn: '1 / -1' }}>You'll show in Staff & Teams as Director (Management), at the top of the organisation chart. Your login keeps Admin and everything else it has now.</p>
      <div className="row gap"><button className="btn" onClick={save}>Add me</button><button className="btn ghost" onClick={() => setOpen(false)}>Cancel</button></div>
    </div>
  );
}

function PhoneTabsPick({ user, pages, value, onChange }) {
  const cur = phoneTabsFor(user, pages).map((n) => n.key);
  const list = [0, 1, 2, 3].map((i) => cur[i] || '');
  const set = (i, k) => { const n = [...list]; n[i] = k; onChange(n.filter(Boolean)); };
  return (
    <div className="ptab-pick">
      {list.map((k, i) => (
        <select key={i} value={k} onChange={(e) => set(i, e.target.value)} aria-label={'Tab ' + (i + 1)}>
          <option value="">— none —</option>
          {pages.map((n) => <option key={n.key} value={n.key} disabled={n.key !== k && list.includes(n.key)}>{n.label}</option>)}
        </select>
      ))}
      {Array.isArray(value) && value.length > 0 && <button type="button" className="link small" onClick={() => onChange(null)}>Back to the normal tabs</button>}
    </div>
  );
}
