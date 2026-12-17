import React, { useEffect, useState } from 'react';
import { backend, updateDoc } from '../data';
import { useDoc, PageHeader, Card, Field, act, useSettings } from '../ui';
import { NAV } from '../constants';
import { rolesOf, roleLabel, hasAny, techOnly } from '../roles';
import { loginLabel } from '../utils';
import { TextSizeSwitch } from '../textSize';
import { getPrefs, onPrefs, savePrefs } from '../prefs';
import { useOfficeView, setOfficeView } from '../office';

/* ================= MY SETTINGS =================
   Each person's own settings. Saved on their login, so they follow them to every phone and computer. */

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
        <dl className="dl">
          <dt>Name</dt><dd>{user.name || '—'}</dd>
          <dt>Role</dt><dd>{roleLabel(user)}</dd>
          <dt>Login</dt><dd>{loginLabel(user.email)}</dd>
          {staff?.office && <><dt>Office</dt><dd>{staff.office}</dd></>}
        </dl>
        {user.staffId && staff ? <MyStaffDetails user={user} staff={staff} /> : <p className="muted small">Your login is not linked to a staff record, so phone and quotation sign-off are set by the Admin.</p>}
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
          {ov.multi && <Field label="Office shown" hint="Which office's lists open first. You can still switch at the top.">
            <select value={ov.view} onChange={(e) => { setOfficeView(e.target.value); save({ officeView: e.target.value }); }}>
              <option value="all">All offices</option>
              {ov.names.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </Field>}
        </div>
      </Card>

      <Card title="WhatsApp">
        <Field label="My sign-off" hint="Added at the end of every WhatsApp message you send from the system — quotations, invoices, reminders. Leave empty for none.">
          <textarea rows={2} defaultValue={p.waSign || ''} placeholder={'Regards,\n' + (user.name || 'Your name') + ', Dee Cee Elevators · ' + (staff?.phone || '98xxxxxxxx')}
            onBlur={(e) => { if ((e.target.value || '').trim() !== (p.waSign || '')) save({ waSign: e.target.value.trim() }, e.target.value.trim() ? 'Sign-off saved' : 'Sign-off removed'); }} />
        </Field>
      </Card>

      {alerts && <Card title="New complaint alerts">
        <label className="check"><input type="checkbox" checked={p.alertBar !== false} onChange={(e) => save({ alertBar: e.target.checked })} /> Show the red banner at the top when a new complaint comes in</label>
        <label className="check"><input type="checkbox" checked={p.alertSound !== false} disabled={p.alertBar === false} onChange={(e) => save({ alertSound: e.target.checked })} /> Play a sound with it</label>
        <DesktopAlerts />
      </Card>}

      <Card title="Password"><ChangePassword /></Card>
    </div>
  );
}

// phone and quotation sign-off from the person's own staff record
function MyStaffDetails({ user, staff }) {
  const [phone, setPhone] = useState(staff.phone || '');
  const [sig, setSig] = useState(staff.quoteSignature || '');
  const sales = hasAny(user, 'sales');
  const changed = phone !== (staff.phone || '') || (sales && sig !== (staff.quoteSignature || ''));
  return (
    <div className="form-grid" style={{ marginTop: 10 }}>
      <Field label="My mobile" hint="Shown to clients on their portal and used for your day list on WhatsApp"><input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
      {sales && <Field label="My quotation sign-off (page 1)" span={2} hint="One line per row. The first line (name) prints in bold."><textarea rows={5} value={sig} onChange={(e) => setSig(e.target.value)} /></Field>}
      {changed && <div><button className="btn" onClick={() => act(() => updateDoc('staff', staff.id, { phone: phone.trim(), ...(sales ? { quoteSignature: sig } : {}) }, staff.name), 'Saved')}>Save my details</button></div>}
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

function ChangePassword() {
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
      <div><button className="btn" type="submit">Change password</button></div>
    </form>
  );
}
