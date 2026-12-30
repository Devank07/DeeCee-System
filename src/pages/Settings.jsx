import { DeletePersonModal } from './DeleteUser';
import React, { useState } from 'react';
import { useCol, PageHeader, Card, DataTable, Modal, Field, Select, useForm, act, Badge, Tabs, useSettings, Note } from '../ui';
import { setDoc, updateDoc, backend, DEMO, me, wipeData, logAudit, setQuiet, queryOnce, audit } from '../data';
import { ROLES, STATE_NAMES } from '../constants';
import { downloadFile, fmtDate, compressImage } from '../utils';
import { buildRef, officesOf } from '../proposal';
import { rolesOf, roleLabel } from '../roles';
import { RoleChecks } from './Access';
import ImportOld from './Import';
import WebsiteSettings from './WebsiteSettings';

export default function Settings({ params }) {
  const tab = ['users', 'data', 'import', 'website'].includes(params[0]) ? params[0] : 'company';
  return (
    <div className="page">
      <PageHeader title="Settings" sub="Company details, user logins and data backup" />
      <Tabs value={tab} onChange={(k) => (location.hash = '#/settings/' + k)} tabs={[{ key: 'company', label: 'Company' }, { key: 'users', label: 'Logins & access' }, { key: 'website', label: 'Website' }, { key: 'import', label: 'Import old data' }, { key: 'data', label: 'Backup & reset' }]} />
      {tab === 'company' && <Company />}
      {tab === 'users' && <Users />}
      {tab === 'website' && <WebsiteSettings />}
      {tab === 'import' && <ImportOld />}
      {tab === 'data' && <Data />}
    </div>
  );
}

function Company() {
  const s = useSettings();
  return <CompanyForm key={s.id ? 'loaded' : 'empty'} s={s} />;
}
function CompanyForm({ s }) {
  const { f, bind, set } = useForm({ ...s });
  const people = useCol('staff').filter((x) => x.active !== false).map((x) => ({ value: x.id, label: x.name + (x.designation ? ' · ' + x.designation : '') }));
  const save = () => { const { id, createdAt, updatedAt, ...data } = f; return act(() => setDoc('settings', 'company', data, true, 'Company details'), 'Saved'); };
  const sig = async (e) => { const file = e.target.files[0]; e.target.value = ''; if (file) set('signature', await compressImage(file, 600, 0.85)); };
  return (
    <>
      <Card title="Company details (printed on quotations, invoices, POs & challans)" actions={<button className="btn" onClick={save}>Save</button>}>
        <div className="form-grid">
          <Field label="Company name (letterhead)"><input {...bind('name')} /></Field>
          <Field label="Tagline"><input {...bind('tagline')} /></Field>
          <Field label="Name for sign-off" hint="“For DEE CEE ELEVATORS (P) LTD”"><input {...bind('shortName')} /></Field>
          <Field label="Name in letter text"><input {...bind('letterName')} /></Field>
          <Field label="Address (footer of every page)" span={2}><textarea rows={2} {...bind('address')} /></Field>
          <Field label="State (for GST)" hint="Same state → CGST+SGST, other states → IGST"><Select options={STATE_NAMES} {...bind('state')} /></Field>
          <Field label="Phone"><input {...bind('phone')} /></Field>
          <Field label="Email"><input {...bind('email')} /></Field>
          <Field label="Website"><input {...bind('website')} /></Field>
          <Field label="Client portal address" hint="The web address clients open. Sent to clients in the portal invite."><input {...bind('portalUrl')} placeholder="https://deecee-elevators.web.app" /></Field>
          <Field label="Google review link" hint="Clients who give 4–5 stars are asked to post a Google review here. From your Google Business profile → Ask for reviews"><input {...bind('googleReviewUrl')} placeholder="https://g.page/r/…/review" /></Field>
          <Field label="AMC renewal increase (%)" hint="Renewal offers = last year's AMC value + this %"><input type="number" {...bind('amcIncrease')} placeholder="5" /></Field>
          <Field label="GSTIN"><input {...bind('gstin')} /></Field>
          <Field label="PAN"><input {...bind('pan')} /></Field>
          <Field label="Ticket types" span={2} hint="One per line: Name | steps separated by ; | photo sign (what the worker must give before completing). Used in Tasks → New ticket."><textarea rows={6} {...bind('ticketTypes')} placeholder="Type name | step; step; step | photo sign" /></Field>
          <Field label="Jobs per person per day" hint="The calendar colours a person's day amber at this number of tickets / jobs and red above it"><input type="number" min="1" {...bind('dayLimit', 'number')} placeholder="4" /></Field>
          <Field label="Holidays" span={2} hint="One per line: date and name, e.g. 2026-12-25 Christmas. Shown on the calendar; giving work on a holiday shows a warning."><textarea rows={4} {...bind('holidays')} placeholder="YYYY-MM-DD Holiday name" /></Field>
          <Field label="Advance received → ticket to" hint="A “Material pickup / delivery” ticket is made for this person when the advance is confirmed. Leave empty for none."><Select options={people} placeholder="— No automatic ticket —" {...bind('autoTkAdvance')} /></Field>
          <Field label="Handover → 30-day check ticket to" hint="A “Service visit” ticket due 30 days after handover. Leave empty for none."><Select options={people} placeholder="— No automatic ticket —" {...bind('autoTkHandover')} /></Field>
          <Field label="Site survey sent to a team" span={2}><label className="check"><input type="checkbox" checked={!!f.autoTkSurvey} onChange={(e) => set('autoTkSurvey', e.target.checked)} /> Also make a “Site measurement” ticket for the team leader (if your teams work from tickets)</label></Field>
          <Field label="Offices quotations are sent from" span={2} hint="One office per line: City | full address. With two or more offices, every enquiry belongs to one office (its own quotation number series below), and the switch at the top of the screen shows one office's work or all."><textarea rows={2} {...bind('offices')} placeholder="City | full address of the office" /></Field>
          <Field label="Bank details (printed on quotations & invoices)" span={2} hint="One line per row: account name, bank & account no., IFSC, branch"><textarea rows={3} {...bind('bank')} /></Field>
        </div>
        <h4 className="section-title">Tally ledger names (for Billing → Export for CA / Tally)</h4>
        <p className="muted small">Type the ledger names exactly as they are in your Tally. Leave a box blank to use the name shown in grey.</p>
        <div className="form-grid four">
          <Field label="Sales ledger"><input {...bind('tallySales')} placeholder="Sales - Lifts" /></Field>
          <Field label="CGST ledger"><input {...bind('tallyCgst')} placeholder="Output CGST" /></Field>
          <Field label="SGST ledger"><input {...bind('tallySgst')} placeholder="Output SGST" /></Field>
          <Field label="IGST ledger"><input {...bind('tallyIgst')} placeholder="Output IGST" /></Field>
          <Field label="Round off ledger"><input {...bind('tallyRound')} placeholder="Round Off" /></Field>
          <Field label="Bank ledger"><input {...bind('tallyBank')} placeholder="Bank" /></Field>
          <Field label="Cash ledger"><input {...bind('tallyCash')} placeholder="Cash" /></Field>
          <Field label="Client ledger group"><input {...bind('tallyDebtors')} placeholder="Sundry Debtors" /></Field>
        </div>
      </Card>
      <Card title="Quotation settings" actions={<button className="btn" onClick={save}>Save</button>}>
        <div className="form-grid">
          <Field label="Reference prefix"><input {...bind('quotePrefix')} /></Field>
          <Field label={officesOf(f).length > 1 ? `Next quotation serial no. — ${officesOf(f)[0].name}` : 'Next quotation serial no.'} hint={'Next ref looks like ' + buildRef(f.quotePrefix, 'Uttar Pradesh', 'AG', f.quoteNextSerial)}><input type="number" {...bind('quoteNextSerial', 'number')} /></Field>
          {officesOf(f).slice(1).map((o) => { const k = 'quoteNext_' + o.name.toUpperCase().replace(/[^A-Z0-9]/g, ''); return <Field key={k} label={`First quotation serial no. — ${o.name}`} hint={`${o.name} has its own number series. Used only until its first quotation is made; after that it counts on by itself.`}><input type="number" {...bind(k, 'number')} placeholder="e.g. 1001" /></Field>; })}
          <Field label="Default note after GST line"><input {...bind('freightNote')} /></Field>
          <Field label="Default GST %"><input type="number" {...bind('defaultGst', 'number')} /></Field>
          <Field label="AMC without material (% / year)"><input type="number" {...bind('amcWithout', 'number')} /></Field>
          <Field label="Comprehensive AMC (% / year)"><input type="number" {...bind('amcComp', 'number')} /></Field>
          <Field label="Default HSN for lift supply" hint="Confirm codes with your CA"><input {...bind('hsnSupply')} /></Field>
          <Field label="Default SAC for installation / AMC"><input {...bind('sacService')} /></Field>
          <Field label="Service visit charge (₹, without GST)" hint="Filled in when a chargeable ticket is invoiced; change it on the invoice if needed"><input type="number" {...bind('visitCharge', 'number')} placeholder="e.g. 1500" /></Field>
          <Field label="Stock tracking" span={2} hint="Off: the Material team just updates Procuring → Ready → Dispatched with a typed list. On: shows Material & Stock (items, stock levels, purchase orders) and dispatch reduces stock."><label className="check"><input type="checkbox" checked={!!f.useStock} onChange={(e) => set('useStock', e.target.checked)} /> Keep stock of items in the software</label></Field>
        </div>
        <div className="field"><span className="field-label">Authorised signatory signature (printed on page 4 and on invoices)</span>
          <div className="row gap wrap">
            {f.signature ? <img src={f.signature} alt="Signature" className="sig-preview" /> : <span className="muted small">No signature uploaded</span>}
            <label className="btn ghost sm file-btn">Upload signature photo<input type="file" accept="image/*" hidden onChange={sig} /></label>
            {f.signature && <button className="btn ghost sm" onClick={() => set('signature', '')}>Remove</button>}
          </div>
          <span className="hint">Sign on white paper, take a clear photo, crop it close. Click Save after uploading.</span>
        </div>
      </Card>
    </>
  );
}

function Users() {
  const users = useCol('users');
  const staff = useCol('staff');
  const clients = useCol('clients');
  const [create, setCreate] = useState(false);
  const [edit, setEdit] = useState(null);
  // everyone: logins, plus staff who don't have a login yet (so nobody added in Staff & Teams is missing here)
  const noLogin = staff.filter((x) => x.active !== false && !users.some((u) => u.staffId === x.id)).map((x) => ({ id: 'staff_' + x.id, _staff: x, name: x.name, email: '', staffId: x.id, noLogin: true }));
  const rows = [...users.filter((x) => !x.movedTo), ...noLogin];
  return (
    <>
      <div className="chips"><p className="muted small">Tip: the easiest way to add a person is <b>Staff &amp; Teams → Staff directory → + Add staff</b>, which creates their staff record and login together.</p><span className="spacer" /><button className="btn" onClick={() => setCreate(true)}>+ Create login</button></div>
      <Card pad={false}>
        <DataTable csvName="users" rows={rows} onRow={(r) => (r.noLogin ? setCreate({ staffId: r.staffId }) : setEdit(r))} initialSort={{ key: 'name' }} searchable
          columns={[
            { key: 'name', label: 'Name' },
            { key: 'email', label: 'Login email', render: (r) => (r.noLogin ? <span className="muted">No login yet</span> : r.email), csv: (r) => r.email || '' },
            { key: 'role', label: 'Access', render: (r) => r.noLogin ? <button className="btn ghost sm" onClick={(e) => { e.stopPropagation(); setCreate({ staffId: r.staffId }); }}>Give login</button> : <span className="role-chips">{rolesOf(r).map((x) => <Badge key={x} tone={x === 'admin' ? 'amber' : x === 'client' ? 'green' : 'blue'}>{ROLES[x] || x}</Badge>)}</span>, csv: (r) => roleLabel(r) },
            { key: 'link', label: 'Linked to', value: (r) => (r.staffId ? staff.find((s) => s.id === r.staffId)?.name : r.clientId ? clients.find((c) => c.id === r.clientId)?.name : '—') || '—' },
            { key: 'active', label: 'Status', render: (r) => (r.noLogin ? <Badge tone="grey">Staff only</Badge> : <Badge>{r.active === false ? 'Disabled' : 'Active'}</Badge>), csv: (r) => (r.noLogin ? 'No login' : r.active === false ? 'Disabled' : 'Active') },
          ]} />
      </Card>
      {create && <CreateUser staff={staff} clients={clients} users={users} initialStaffId={create.staffId} onClose={() => setCreate(false)} />}
      {edit && <EditUser u={edit} staff={staff} clients={clients} onClose={() => setEdit(null)} />}
    </>
  );
}

function CreateUser({ staff, clients, users, initialStaffId, onClose }) {
  const [kind, setKind] = useState('staff');
  const { f, setF, bind } = useForm({ email: staff.find((x) => x.id === initialStaffId)?.email || '', password: '', staffId: initialStaffId || '', clientId: '' });
  const [roles, setRoles] = useState([]);
  const free = staff.filter((s) => !users.some((u) => u.staffId === s.id));
  const save = async () => {
    const fail = (m) => act(async () => { throw new Error(m); });
    if (!f.email || (f.password || '').length < 6) return fail('Email and a password of at least 6 characters are required');
    if (kind === 'staff' && !f.staffId) return fail('Pick the staff member');
    if (kind === 'staff' && !roles.length) return fail('Tick at least one access area');
    if (kind === 'client' && !f.clientId) return fail('Pick the client');
    const r = kind === 'client' ? ['client'] : roles;
    const name = kind === 'client' ? clients.find((c) => c.id === f.clientId)?.name : staff.find((s) => s.id === f.staffId)?.name;
    await act(() => backend().createAccount({ email: f.email, password: f.password, name: name || f.email, roles: r, role: r[0], ...(kind === 'client' ? { clientId: f.clientId } : { staffId: f.staffId }) }), 'Login created — share the email & password with them');
    onClose();
  };
  return (
    <Modal title="Create login" wide onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Create</button></>}>
      <div className="seg-choice"><button className={kind === 'staff' ? 'on ok' : ''} onClick={() => setKind('staff')}>Staff member</button><button className={kind === 'client' ? 'on ok' : ''} onClick={() => setKind('client')}>Client (portal)</button></div>
      <div className="form-grid">
        {kind === 'staff'
          ? <Field label="Staff member"><Select options={free.map((s) => ({ value: s.id, label: `${s.name} — ${s.department}` }))} value={f.staffId} onChange={(e) => { const st = staff.find((x) => x.id === e.target.value); setF((p) => ({ ...p, staffId: e.target.value, email: p.email || st?.email || '' })); }} /></Field>
          : <Field label="Client"><Select options={clients.map((c) => ({ value: c.id, label: c.name }))} {...bind('clientId')} /></Field>}
        <Field label="Login email"><input type="email" {...bind('email')} /></Field>
        <Field label="Temporary password" hint="At least 6 characters"><input {...bind('password')} /></Field>
      </div>
      {kind === 'staff' && <><h4 className="section-title">Access</h4><RoleChecks value={roles} onChange={setRoles} /></>}
    </Modal>
  );
}

/* New email for a login: a new login takes over (same name, access, staff record), tickets move to it, the old one is switched off */
function ChangeEmail({ u, self, onClose, onDone }) {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState('');
  const save = () => act(async () => {
    const e = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new Error('Type a valid email address');
    if (e === (u.email || '').toLowerCase()) throw new Error('That is the same email');
    if (pw.length < 6) throw new Error('Password must be at least 6 characters');
    setBusy('Making the new login…');
    const nid = await backend().changeLoginEmail(u.id, e, pw);
    // what pointed at the old login now points at the new one
    setBusy('Moving their tickets…');
    for (const [col, field] of [['tasks', 'byUid'], ['tasks', 'assigneeUid'], ['taskRepeats', 'byUid']]) {
      const rows = await queryOnce(col, [[field, '==', u.id]]).catch(() => []);
      for (const r of rows) await setQuiet(col, r.id, { [field]: nid });
    }
    await audit('Login email changed', 'users', nid, `${u.email} → ${e}`);
    setBusy('');
    if (self) setTimeout(() => backend().logout?.(), 1500);
  }, self ? 'Email changed — sign in again with the new email' : `Done — ${u.name || 'they'} now sign in with ${email.trim()}`).then(onDone).catch(() => setBusy(''));
  return (
    <Modal title={'Change login email — ' + (u.name || u.email)} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose} disabled={!!busy}>Cancel</button><button className="btn" onClick={save} disabled={!!busy}>{busy || 'Change email'}</button></>}>
      <p className="small">Now: <b>{u.email}</b></p>
      <div className="form-grid">
        <Field label="New email *"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" autoFocus /></Field>
        <Field label="Password for the new email *" hint="At least 6 characters — tell them, they can change it later"><input value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password" /></Field>
      </div>
      <p className="muted small">They keep their name, access, staff record, tickets and diary. The old email stops working at once.{!DEMO ? ' To remove the old email completely, delete it in the Firebase console → Authentication.' : ''}{self ? ' You will be signed out and must sign in with the new email.' : ''}</p>
    </Modal>
  );
}

function EditUser({ u, staff, clients, onClose }) {
  const [roles, setRoles] = useState(rolesOf(u));
  const [name, setName] = useState(u.name || '');
  const [staffId, setStaffId] = useState(u.staffId || '');
  const self = u.id === me()?.id;
  const client = rolesOf(u).includes('client');
  const [del, setDel] = useState(false);
  const [move, setMove] = useState(false);
  const [officeLock, setOfficeLock] = useState(u.officeLock || '');
  const [noPrice, setNoPrice] = useState(!!u.limits?.noPriceEdit);
  const company = useSettings();
  const offices = officesOf(company).map((o) => o.name);
  const save = async (patch = {}) => {
    if (!client && !roles.length) return act(async () => { throw new Error('Tick at least one access area'); });
    const r = client ? ['client'] : roles.includes('admin') ? ['admin', ...roles.filter((x) => x !== 'admin')] : roles;
    await act(() => updateDoc('users', u.id, { name, roles: r, role: r[0], ...(client ? {} : { staffId: staffId || null, officeLock: officeLock || null, limits: { maxDiscount: null, noPriceEdit: noPrice } }), ...patch }, u.email), 'Login updated');
    onClose();
  };
  return (
    <Modal title={u.email} wide onClose={onClose} footer={<>
      {!self && <button className="btn ghost danger" onClick={() => save({ active: !(u.active !== false) })}>{u.active === false ? 'Re-enable login' : 'Disable login'}</button>}
      {!self && <button className="btn ghost danger" onClick={() => setDel(true)}>Delete</button>}
      <span className="spacer" />
      <button className="btn ghost" onClick={() => setMove(true)}>Change email</button>
      {!DEMO && <button className="btn ghost" onClick={() => act(() => backend().resetPassword(u.email), 'Password reset email sent')}>Send password reset</button>}
      <button className="btn" onClick={() => save()}>Save</button>
    </>}>
      <div className="form-grid">
        <Field label="Display name"><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        {client ? <Field label="Client"><input disabled value={clients.find((c) => c.id === u.clientId)?.name || ''} /></Field>
          : <Field label="Staff record"><Select options={staff.map((s) => ({ value: s.id, label: s.name }))} value={staffId} onChange={(e) => setStaffId(e.target.value)} /></Field>}
      </div>
      {!client && <><h4 className="section-title">Access</h4><RoleChecks value={roles} onChange={setRoles} lockAdmin={self} /></>}
      {!client && !roles.includes('admin') && <>
        <h4 className="section-title">Limits for this person</h4>
        <div className="form-grid">
          {offices.length > 1 && <Field label="Office" hint="Locked to one office: they only see that office's lists and cannot switch"><select value={officeLock} onChange={(e) => setOfficeLock(e.target.value)}><option value="">All offices (can switch)</option>{offices.map((o) => <option key={o} value={o}>Only {o}</option>)}</select></Field>}
        </div>
        {roles.includes('sales') && <label className="check"><input type="checkbox" checked={noPrice} onChange={(e) => setNoPrice(e.target.checked)} /> Cannot change prices on quotations (uses the prices from lift presets and standard price lines)</label>}
      </>}
      {self && <p className="muted small">You can't remove your own Admin access or disable yourself.</p>}
      {u.createdAt && <p className="muted small">Created {fmtDate(u.createdAt)}</p>}
      {move && <ChangeEmail u={u} self={self} onClose={() => setMove(false)} onDone={onClose} />}
      {del && <DeletePersonModal login={u} staff={staff.find((s) => s.id === u.staffId) || null} onClose={() => setDel(false)} onDone={onClose} />}
    </Modal>
  );
}

function Data() {
  const [busy, setBusy] = useState(false);
  const exportAll = async () => {
    setBusy(true);
    try {
      const all = await backend().exportAll();
      downloadFile(`deecee-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(all, null, 1), 'application/json');
      await setQuiet('settings', 'backup', { at: Date.now(), by: me()?.name || '' }).catch(() => {});
    } finally { setBusy(false); }
  };
  return (
    <>
    <Card title="Backup">
      <p>Download a complete copy of all company records (clients, orders, invoices, AMC, stock, staff…) as a JSON file. Keep a monthly copy on your computer or Google Drive. Uploaded drawings are not included — keep the original drawing files in your drawing team's folder.</p>
      <div className="row gap">
        <button className="btn" onClick={exportAll} disabled={busy}>{busy ? 'Preparing…' : 'Download full backup'}</button>
        {DEMO && <button className="btn ghost danger" onClick={() => backend().resetDemo()}>Reset demo data</button>}
      </div>
      <p className="muted small">Every table in the app also has an “Export CSV” button for Excel.</p>
    </Card>
    <ResetData onBackup={exportAll} busyBackup={busy} />
    </>
  );
}

const RESET_GROUPS = [
  { key: 'business', label: 'Clients, enquiries, quotations & orders, invoices, payments, AMC, complaints, field jobs, site diary, tasks, updates, drawings & documents, site photos, client messages, costings', cols: ['clientRequests', 'activity', 'photos', 'files', 'diary', 'tasks', 'visits', 'complaints', 'amcs', 'payments', 'invoices', 'costings', 'projects', 'clients'], fixed: true },
  { key: 'stock', label: 'Stock items, stock ledger, purchase orders, delivery challans, vendors', cols: ['stockMoves', 'dispatches', 'purchaseOrders', 'items', 'vendors'] },
  { key: 'attendance', label: 'Attendance, leave requests and salary slips', cols: ['attendance', 'leaves', 'payslips'] },
  { key: 'clientLogins', label: 'Client portal logins (staff logins are kept)', cols: ['users'] },
  { key: 'numbers', label: 'Restart numbering (client nos., orders, invoices, AMC, complaints… start again from 0001; gallery photo codes continue)', cols: ['counters'] },
  { key: 'audit', label: 'Audit log', cols: ['audit'] },
];

function ResetData({ onBackup, busyBackup }) {
  const company = useSettings();
  const [pick, setPick] = useState({ business: true, stock: true, attendance: true, clientLogins: true, numbers: true, audit: true });
  const [serial, setSerial] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(null);
  const [done, setDone] = useState(null);
  const cols = RESET_GROUPS.filter((g) => g.fixed || pick[g.key]).flatMap((g) => g.cols);
  const run = async () => {
    if (confirm.trim().toUpperCase() !== 'RESET') return act(async () => { throw new Error('Type RESET to confirm'); });
    setBusy('Starting…');
    try {
      await act(async () => {
        const n = await wipeData(cols, (col, k) => setBusy(`Clearing ${col}… (${k})`));
        if (serial && Number(serial) > 0) await setDoc('settings', 'company', { quoteNextSerial: Number(serial) }, true, 'Next quotation serial');
        logAudit('Reset', 'all', `Test data cleared (${n} records): ${RESET_GROUPS.filter((g) => g.fixed || pick[g.key]).map((g) => g.key).join(', ')}`);
        setDone(n);
      }, 'Reset complete');
    } catch { /* shown */ }
    setBusy(null); setConfirm('');
  };
  return (
    <Card title="Reset — clear test data" className="reset-card">
      <p>Use this once when testing is over and you are ready to start using the software for real. It permanently deletes the records you tick below.</p>
      <p className="ok-text small"><b>Always kept:</b> the client photo gallery (all photos, codes, client selections and gallery settings), staff records, site teams, organisation chart, staff logins and their access, company & quotation settings, bank details, signature, monthly salaries.</p>
      <div className="checks">{RESET_GROUPS.map((g) => (
        <label key={g.key} className="check"><input type="checkbox" disabled={g.fixed} checked={g.fixed || !!pick[g.key]} onChange={(e) => setPick({ ...pick, [g.key]: e.target.checked })} /> {g.label}</label>
      ))}</div>
      {pick.numbers && (
        <Field label={`Next quotation serial no. after reset (now ${company.quoteNextSerial || '—'})`} hint="Leave blank to keep it. Enter the next number from your real quotation register.">
          <input type="number" value={serial} onChange={(e) => setSerial(e.target.value)} placeholder={String(company.quoteNextSerial || '')} />
        </Field>
      )}
      <Note tone="red"><b>This cannot be undone.</b> Download a backup first if you might need any of it.</Note>
      <div className="row gap wrap mt">
        <button className="btn ghost" onClick={onBackup} disabled={busyBackup}>{busyBackup ? 'Preparing…' : '1 · Download backup'}</button>
        <input className="reset-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Type RESET" />
        <button className="btn danger-btn" disabled={!!busy || confirm.trim().toUpperCase() !== 'RESET'} onClick={run}>{busy || '2 · Delete test data'}</button>
      </div>
      {done !== null && <p className="ok-text">Done — {done} test records deleted. Open the Dashboard: it should be empty and ready for real work.</p>}
      <p className="muted small">Client portal logins created during testing can still sign in to an empty portal until you remove them in the Firebase console (Authentication → Users). To reuse the same mobile number for a real client, delete it there first.</p>
    </Card>
  );
}
