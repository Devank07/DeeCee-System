import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { addDoc, addQuiet, updateDoc, setDoc, getOne, nextSerial, nextNumber, me, audit } from '../data';
import { useCol, useDoc, Card, Modal, Field, Select, useForm, act, go, Badge, DataTable, Empty, PrintFrame, useSettings, logoUrl, Note } from '../ui';
import { Icon } from '../icons';
import { fmtDate, fmtDateTime, today, daysUntil, addrLine, addDays, addMonths, cleanPhone, num } from '../utils';
import { ComplaintForm } from './Service';
import { TaskList } from './Team';
import { LIFT_BRANDS } from './AmcForm';

/* ================= LIFT REGISTER =================
   Every lift we installed or maintain gets a code (DCL-0001) and a QR sticker.
   Anyone at the building can scan the sticker and report a problem without logging in;
   the report lands in Service → Lift register, where the office turns it into a complaint. */

export const liftToken = () => { const a = new Uint8Array(9); crypto.getRandomValues(a); return [...a].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join(''); };
export const liftUrl = (tag) => `${location.origin}${location.pathname}#/lift/${tag}`;
const liftLabel = (l) => `${l.code}${l.name ? ' · ' + l.name : ''}`;

// keep the small public card (what the QR page shows) in step with the lift
export const publicTag = (l, company) => ({ liftId: l.id, code: l.code, name: l.name || '', client: l.clientName || '', city: l.city || '', phone: company.servicePhone || company.phone || '', company: company.name || '', active: l.active !== false });

export function LiftRegister({ user, openId }) {
  const lifts = useCol('lifts');
  const reports = useCol('liftReports', [['status', '==', 'New']]);
  const amcs = useCol('amcs');
  const openC = useCol('complaints', [['status', 'in', ['Open', 'Assigned', 'In Progress']]]);
  const [form, setForm] = useState(null);
  const [imp, setImp] = useState(false);
  const [print, setPrint] = useState(false);
  const cur = lifts.find((l) => l.id === openId);
  const live = (a) => a.status === 'Active' && daysUntil(a.end) >= 0;
  const amcOf = (l) => amcs.find((a) => live(a) && (a.liftIds || []).includes(l.id)) || amcs.find((a) => live(a) && !(a.liftIds || []).length && (a.projectId ? a.projectId === l.projectId : a.clientId === l.clientId));
  const rows = lifts;
  return (
    <>
      {reports.length > 0 && <QrReports rows={reports} lifts={lifts} />}
      <div className="chips">
        <span className="spacer" />
        <button className="btn ghost" onClick={() => setImp(true)}>Import from Excel</button>
        {lifts.length > 0 && <button className="btn ghost" onClick={() => setPrint(true)}>Print stickers</button>}
        <button className="btn" onClick={() => setForm({})}>+ Add lift</button>
      </div>
      <Card pad={false}>
        <DataTable
          empty={{ icon: 'service', title: 'No lifts registered yet', children: 'Add each lift once it is handed over (or from the client tab). Every lift gets a code and a QR sticker for its machine room or car.' }}
          searchable csvName="lifts" rows={rows} onRow={(r) => go('service/lifts/' + r.id)} initialSort={{ key: 'code' }}
          columns={[
            { key: 'code', label: 'Lift', mobile: 'title', render: (r) => <><b>{r.code}</b>{r.name && <span className="muted"> · {r.name}</span>}</> , csv: (r) => liftLabel(r) },
            { key: 'clientName', label: 'Client / site', mobile: 'sub', render: (r) => <>{r.clientName}<div className="muted small">{addrLine(r.address, r.city)}</div></>, csv: (r) => r.clientName },
            { key: 'spec', label: 'Lift', value: (r) => [r.type, r.capacity, r.stops].filter(Boolean).join(' · ') || '—' },
            { key: 'installDate', label: 'Handed over', value: (r) => (r.installDate ? fmtDate(r.installDate) : '—'), sortValue: (r) => r.installDate || '' },
            { key: 'amc', label: 'AMC', render: (r) => (amcOf(r) ? <Badge tone="green">till {fmtDate(amcOf(r).end)}</Badge> : <Badge tone="grey">None</Badge>), csv: (r) => (amcOf(r) ? 'Active' : 'None') },
            { key: 'open', label: 'Open complaints', render: (r) => { const n = openC.filter((c) => c.liftId === r.id).length; return n ? <Badge tone="red">{n}</Badge> : <span className="muted">—</span>; }, csv: (r) => openC.filter((c) => c.liftId === r.id).length },
          ]}
        />
      </Card>
      {form && <LiftForm initial={form} onClose={() => setForm(null)} />}
      {imp && <LiftImport lifts={lifts} onClose={() => setImp(false)} />}
      {print && <PrintPick lifts={lifts} onClose={() => setPrint(false)} />}
      {cur && <LiftView l={cur} user={user} amc={amcOf(cur)} onClose={() => go('service/lifts')} onEdit={() => setForm(cur)} />}
    </>
  );
}

/* Reports people sent by scanning a sticker — the office checks and makes a complaint */
function QrReports({ rows, lifts }) {
  const [make, setMake] = useState(null);
  const lift = make && lifts.find((l) => l.id === make.liftId);
  return (
    <Card title={<>Reports from QR stickers <Badge tone="red">{rows.length}</Badge></>} className="qr-reports">
      <ul className="list">{[...rows].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).map((r) => {
        const l = lifts.find((x) => x.id === r.liftId);
        return (
          <li key={r.id}>
            <div className="grow">
              <b>{r.issue}</b>
              <div className="small">{l ? `${liftLabel(l)} · ${l.clientName}` : 'Unknown lift'}</div>
              <div className="muted small">{fmtDateTime(r.createdAt)} · {r.name || 'No name'}{r.phone ? <> · <a href={'tel:' + r.phone}>{r.phone}</a></> : ''}</div>
            </div>
            <button className="btn ghost sm" onClick={() => act(() => updateDoc('liftReports', r.id, { status: 'Ignored', handledBy: me()?.name || '' }), 'Marked as not needed')}>Not needed</button>
            <button className="btn sm" onClick={() => setMake(r)}>Make complaint</button>
          </li>
        );
      })}</ul>
      {make && <ComplaintForm onClose={() => setMake(null)}
        initial={{ clientId: lift?.clientId || '', liftId: make.liftId, liftRef: lift ? liftLabel(lift) : '', issue: make.issue + (make.name ? ` (reported by ${make.name})` : ''), contactPhone: make.phone || '', reportedVia: 'QR sticker', priority: /stuck|trapped|fas/i.test(make.issue) ? 'Critical (Trapped / Stuck)' : /stopped/i.test(make.issue) ? 'High' : 'Normal' }}
        onSaved={(cid) => updateDoc('liftReports', make.id, { status: 'Done', complaintId: cid, handledBy: me()?.name || '' })} />}
    </Card>
  );
}

export function LiftForm({ initial = {}, project, onClose }) {
  const company = useSettings();
  const clients = useCol('clients');
  const fromP = project && !initial.id ? {
    clientId: project.clientId, clientName: project.clientName, projectId: project.id, projectCode: project.code || project.quoteNo || '',
    address: project.siteAddress || '', city: project.siteCity || '', type: project.liftSpec?.type || '', capacity: project.liftSpec?.capacity || '', stops: project.liftSpec?.stops || '',
    drive: project.liftSpec?.drive || '', installDate: project.handoverAt ? new Date(project.handoverAt).toISOString().slice(0, 10) : '',
  } : {};
  const { f, bind, setF } = useForm({ name: '', type: '', capacity: '', stops: '', drive: '', installDate: '', licenceNo: '', notes: '', address: '', city: '', ...initial, ...fromP });
  const projects = useCol('projects', [['clientId', '==', f.clientId || '_']], !!f.clientId);
  const pickClient = (id) => { const c = clients.find((x) => x.id === id); setF((s) => ({ ...s, clientId: id, clientName: c?.name || '', address: s.address || c?.address || '', city: s.city || c?.city || '' })); };
  const pickProject = (id) => {
    const p = projects.find((x) => x.id === id);
    setF((s) => ({ ...s, projectId: id || null, projectCode: p?.code || '', ...(p ? { address: p.siteAddress || s.address, city: p.siteCity || s.city, type: s.type || p.liftSpec?.type || '', capacity: s.capacity || p.liftSpec?.capacity || '', stops: s.stops || p.liftSpec?.stops || '', drive: s.drive || p.liftSpec?.drive || '' } : {}) }));
  };
  const save = () => act(async () => {
    if (!f.clientId) throw new Error('Choose the client');
    const { id, createdAt, createdBy, createdByName, updatedAt, updatedBy, ...data } = f;
    data.clientName = clients.find((c) => c.id === f.clientId)?.name || f.clientName || '';
    data.ours = !(data.make || '').trim() || /^dee ?cee/i.test(data.make);
    if (id) {
      await updateDoc('lifts', id, data, liftLabel(f));
      if (f.tag) await setDoc('liftTags', f.tag, publicTag({ ...f, ...data, id }, company), false);
      return;
    }
    const code = 'DCL-' + String(await nextSerial('LIFTNO', 1)).padStart(4, '0');
    const tag = liftToken();
    const newId = await addDoc('lifts', { ...data, code, tag, active: true }, code);
    await setDoc('liftTags', tag, publicTag({ ...data, code, id: newId }, company), false);
    go('service/lifts/' + newId);
  }, f.id ? 'Lift saved' : 'Lift added — print its QR sticker').then(onClose);
  return (
    <Modal title={f.id ? 'Edit lift ' + f.code : 'Add lift'} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>{f.id ? 'Save' : 'Add lift'}</button></>}>
      <div className="form-grid">
        <Field label="Client *" span={2}>{fromP.clientId ? <input value={f.clientName} readOnly /> : <Select options={clients.map((c) => ({ value: c.id, label: c.name }))} value={f.clientId || ''} onChange={(e) => pickClient(e.target.value)} />}</Field>
        {!fromP.projectId && f.clientId && <Field label="Order" span={2}><Select options={projects.filter((p) => !['Enquiry', 'Lost'].includes(p.status)).map((p) => ({ value: p.id, label: `${p.code || p.quoteNo} · ${p.title || ''}` }))} placeholder="— Not linked to an order —" value={f.projectId || ''} onChange={(e) => pickProject(e.target.value)} /></Field>}
        <Field label="Lift name"><input {...bind('name')} placeholder="Which lift at the site, e.g. Lift A or Tower B left" /></Field>
        <Field label="Handed over on"><input type="date" {...bind('installDate')} /></Field>
        <Field label="Site address" span={2}><input {...bind('address')} placeholder="Where the lift is" /></Field>
        <Field label="City"><input {...bind('city')} placeholder="City" /></Field>
        <Field label="Lift licence no."><input {...bind('licenceNo')} placeholder="From the lift inspector (optional)" /></Field>
        <Field label="Make" hint="Leave blank for our own lifts"><input {...bind('make')} list="lift-brands" placeholder="Dee Cee, or Otis, KONE…" /><datalist id="lift-brands">{LIFT_BRANDS.map((b) => <option key={b} value={b} />)}</datalist></Field>
        <Field label="Type"><input {...bind('type')} placeholder="Passenger, home, goods, hospital…" /></Field>
        <Field label="Capacity"><input {...bind('capacity')} placeholder="Persons / kg" /></Field>
        <Field label="Floors / stops"><input {...bind('stops')} placeholder="e.g. G+3 or 4 stops" /></Field>
        <Field label="Drive / machine"><input {...bind('drive')} placeholder="MRL gearless, geared, hydraulic…" /></Field>
        <Field label="Notes" span={2}><textarea rows={2} {...bind('notes')} placeholder="Controller make, machine serial no., anything the service team should know" /></Field>
      </div>
    </Modal>
  );
}

function LiftView({ l, user, amc, onClose, onEdit }) {
  const complaints = useCol('complaints', [['liftId', '==', l.id]]);
  const tickets = useCol('tasks', [['liftId', '==', l.id]]);
  const [show, setShow] = useState(null); // sticker | complaint
  const [qr, setQr] = useState('');
  useEffect(() => { if (l.tag) QRCode.toDataURL(liftUrl(l.tag), { margin: 1, width: 320, errorCorrectionLevel: 'M' }).then(setQr).catch(() => {}); }, [l.tag]);
  if (show === 'sticker') return <QrSticker lifts={[l]} onClose={() => setShow(null)} />;
  const hist = [
    ...complaints.map((c) => ({ at: c.reportedAt || c.createdAt, k: 'c' + c.id, el: <><b>{c.number}</b> <Badge>{c.status}</Badge> {c.issue}<div className="muted small">{c.teamName ? 'Team: ' + c.teamName : ''}{c.closedNote ? ' · ' + c.closedNote : ''}</div></>, go: 'service/complaints/' + c.id })),
  ].sort((a, b) => (b.at || 0) - (a.at || 0));
  return (
    <Modal title={<>{l.code} {l.name && <span className="muted">· {l.name}</span>}</>} onClose={onClose} footer={<>
      <button className="btn ghost" onClick={onEdit}>Edit</button>
      <span className="spacer" />
      <button className="btn ghost" onClick={() => setShow('complaint')}>Log complaint</button>
      <button className="btn" onClick={() => setShow('sticker')}>Print QR sticker</button>
    </>}>
      <div className="lift-head">
        <dl className="dl grow">
          <dt>Client</dt><dd><b>{l.clientName}</b>{l.projectId && <> · <a href={'#/orders/' + l.projectId}>{l.projectCode || 'order'}</a></>}</dd>
          <dt>Site</dt><dd>{addrLine(l.address, l.city) || '—'}</dd>
          <dt>Make</dt><dd>{l.make && !/^dee ?cee/i.test(l.make) ? <>{l.make} <Badge tone="amber">Other brand</Badge></> : 'Dee Cee'}</dd>
          <dt>Lift</dt><dd>{[l.type, l.capacity, l.stops, l.drive].filter(Boolean).join(' · ') || '—'}</dd>
          <dt>Handed over</dt><dd>{l.installDate ? fmtDate(l.installDate) : '—'}</dd>
          <dt>Licence</dt><dd>{l.licenceNo || '—'}</dd>
          <dt>AMC</dt><dd>{amc ? <><a href={'#/service/amc/' + amc.id}>{amc.number}</a> · {amc.type} · active till <b>{fmtDate(amc.end)}</b></> : <span className="danger-text">No active AMC</span>}</dd>
        </dl>
        {qr && <a className="lift-qr" href={liftUrl(l.tag)} target="_blank" rel="noreferrer" title="Open the page the QR shows"><img src={qr} alt="QR code" /><span className="muted small">Scan to report</span></a>}
      </div>
      {l.notes && <p className="pre small">{l.notes}</p>}
      <h4 className="section-title">Complaints on this lift ({complaints.length})</h4>
      {hist.length ? <ul className="list hist-list">{hist.map((h) => <li key={h.k} onClick={() => go(h.go)} className="clickable"><span className="muted small nowrap">{fmtDate(h.at)}</span><div className="grow">{h.el}</div></li>)}</ul> : <p className="muted small">No complaints yet.</p>}
      {tickets.length > 0 && <><h4 className="section-title">Tickets on this lift ({tickets.length})</h4><TaskList rows={tickets} user={user} showWho /></>}
      {show === 'complaint' && <ComplaintForm onClose={() => setShow(null)} initial={{ clientId: l.clientId, liftId: l.id, liftRef: liftLabel(l) }} />}
    </Modal>
  );
}

/* Stickers to put in the car / machine room: logo, QR, lift code and the service number */
export function QrSticker({ lifts, onClose }) {
  const company = useSettings();
  const [codes, setCodes] = useState({});
  useEffect(() => {
    Promise.all(lifts.map((l) => QRCode.toDataURL(liftUrl(l.tag), { margin: 1, width: 480, errorCorrectionLevel: 'M' }).then((u) => [l.id, u]))).then((a) => setCodes(Object.fromEntries(a)));
  }, [lifts.map((l) => l.id).join()]);
  const phone = company.servicePhone || company.phone;
  return (
    <PrintFrame title={'QR sticker ' + lifts.map((l) => l.code).join(', ')} fileName={'QR sticker ' + lifts.map((l) => l.code).join(' ')} onClose={onClose}>
      <div className="print-area qr-sheet">
        {lifts.map((l) => (
          <div key={l.id} className="qr-sticker">
            <div className="qr-top"><img src={logoUrl} alt="" /><div><b>{company.name}</b><div>Lift service &amp; breakdown</div></div></div>
            <div className="qr-big">Lift not working?</div>
            <div className="qr-sub">Scan with your phone camera to report it</div>
            {codes[l.id] && <img className="qr-img" src={codes[l.id]} alt="" />}
            <div className="qr-code">{l.code}{l.name ? ' · ' + l.name : ''}</div>
            {phone && <div className="qr-phone">Or call {phone}</div>}
          </div>
        ))}
      </div>
    </PrintFrame>
  );
}

/* Lifts of one order, on the client tab */
export function OrderLifts({ p }) {
  const lifts = useCol('lifts', [['projectId', '==', p.id]]);
  const [form, setForm] = useState(false);
  const [print, setPrint] = useState(false);
  const want = Number(p.lifts) || 1;
  return (
    <Card title={<>Lifts &amp; QR stickers {lifts.length > 0 && <Badge>{lifts.length}</Badge>}</>} actions={<>
      {lifts.length > 0 && <button className="btn ghost sm" onClick={() => setPrint(true)}>Print stickers</button>}
      <button className="btn ghost sm" onClick={() => setForm(true)}>+ Add lift</button>
    </>}>
      {lifts.length ? <ul className="list">{lifts.map((l) => <li key={l.id} className="clickable" onClick={() => go('service/lifts/' + l.id)}><b>{l.code}</b><span className="grow">{l.name || '—'} <span className="muted small">{[l.type, l.capacity, l.stops].filter(Boolean).join(' · ')}</span></span><span className="chev">›</span></li>)}</ul>
        : <p className="muted small">Register the {want > 1 ? want + ' lifts' : 'lift'} of this order to get a QR sticker for each — anyone at the site can scan it to report a breakdown, and every complaint is kept on the lift’s history.</p>}
      {lifts.length > 0 && lifts.length < want && <p className="muted small">{want - lifts.length} more lift{want - lifts.length > 1 ? 's' : ''} in this order not registered yet.</p>}
      {form && <LiftForm project={p} initial={{ name: want > 1 ? 'Lift ' + String.fromCharCode(65 + lifts.length) : '' }} onClose={() => setForm(false)} />}
      {print && <QrSticker lifts={lifts} onClose={() => setPrint(false)} />}
    </Card>
  );
}

/* ================= PUBLIC PAGE (no login) — what the QR opens ================= */
const QUICK = ['Lift has stopped', 'Someone is stuck inside', 'Door not opening / closing', 'Noise or jerks while moving', 'Button or display not working'];
export function LiftPublic({ tag }) {
  const [info, setInfo] = useState(undefined);
  const [f, setF] = useState({ issue: '', name: '', phone: '' });
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { getOne('liftTags', tag).then((x) => setInfo(x || null)).catch(() => setInfo(null)); }, [tag]);
  const send = async () => {
    setErr('');
    if (f.issue.trim().length < 3) return setErr('Please say what is wrong with the lift.');
    if (!/^[0-9+ ]{10,15}$/.test(f.phone.trim())) return setErr('Please give your mobile number so our team can call you.');
    setBusy(true);
    try {
      await addDoc('liftReports', { tag, liftId: info.liftId, issue: f.issue.trim().slice(0, 500), name: f.name.trim().slice(0, 60), phone: f.phone.trim(), status: 'New' });
      setSent(true);
    } catch { setErr('Could not send. Please call us instead.'); }
    setBusy(false);
  };
  if (info === undefined) return <div className="center-screen"><div className="spinner" /></div>;
  const stuck = /stuck/i.test(f.issue);
  return (
    <div className="lift-pub">
      <div className="lp-card">
        <div className="lp-head"><img src={logoUrl} alt="" /><div><b>{info?.company || 'Dee Cee Elevators'}</b><div className="muted small">Lift service</div></div></div>
        {!info || info.active === false ? <p>This sticker is not active. {info?.phone ? <>Please call <a href={'tel:' + info.phone}>{info.phone}</a>.</> : ''}</p> : sent ? (
          <div className="lp-done"><Icon k="check" size={32} /><h2>Thank you — we got it</h2><p>Our service team will call you on {f.phone} soon.</p>{info.phone && <a className="btn" href={'tel:' + info.phone}><Icon k="phone" /> Call {info.phone}</a>}</div>
        ) : (<>
          <div className="lp-lift"><span className="muted small">Lift</span><b>{info.code}{info.name ? ' · ' + info.name : ''}</b><span className="small">{info.client}{info.city ? ', ' + info.city : ''}</span></div>
          <h2>What is the problem?</h2>
          <div className="chips">{QUICK.map((x) => <button key={x} className={'chip' + (f.issue === x ? ' on' : '')} onClick={() => setF((s) => ({ ...s, issue: x }))}>{x}</button>)}</div>
          {stuck && info.phone && <Note tone="red"><b>If someone is stuck, call now:</b> <a href={'tel:' + info.phone}>{info.phone}</a>. Do not try to open the doors yourself.</Note>}
          <Field label="Tell us more"><textarea rows={3} value={f.issue} onChange={(e) => setF((s) => ({ ...s, issue: e.target.value }))} placeholder="What happened, which floor" /></Field>
          <Field label="Your name"><input value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} placeholder="Name" /></Field>
          <Field label="Your mobile *"><input value={f.phone} inputMode="tel" onChange={(e) => setF((s) => ({ ...s, phone: e.target.value }))} placeholder="So our team can call you" /></Field>
          {err && <p className="danger-text small">{err}</p>}
          <button className="btn lp-send" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send to service team'}</button>
          {info.phone && <a className="btn ghost lp-send" href={'tel:' + info.phone}><Icon k="phone" /> Call {info.phone}</a>}
        </>)}
      </div>
    </div>
  );
}

/* ================= IMPORT LIFTS FROM EXCEL =================
   One row per lift. Clients are matched by phone, then by name (new ones are created).
   Rows of the same client with the same AMC dates become one AMC covering those lifts. */
const COLS = [
  ['client', 'Client name', true], ['phone', 'Phone'], ['address', 'Site address'], ['city', 'City'], ['name', 'Lift name'], ['type', 'Type'], ['capacity', 'Capacity'],
  ['stops', 'Floors / stops'], ['drive', 'Drive / machine'], ['installDate', 'Handover date'], ['licenceNo', 'Licence no.'], ['amcType', 'AMC type'], ['amcStart', 'AMC start'],
  ['amcEnd', 'AMC end'], ['amcValue', 'AMC value per year'], ['visits', 'Visits per year'], ['notes', 'Notes'],
];
const DATE_COLS = new Set(['installDate', 'amcStart', 'amcEnd']);
const ymdOf = (v) => {
  if (v == null || v === '') return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  const t2 = String(v).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t2); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/.exec(t2); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return '';
};
const cellVal = (c) => { const v = c?.value; if (v && typeof v === 'object' && !(v instanceof Date)) return v.result ?? v.text ?? (v.richText ? v.richText.map((r) => r.text).join('') : ''); return v; };
const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');

async function templateFile() {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Lifts');
  ws.addRow(COLS.map((c) => c[1] + (c[2] ? ' *' : '')));
  ws.addRow(['Sharma Residency', '9876543210', 'Plot 12, Civil Lines', 'Agra', 'Lift A', 'Passenger', '6 persons', 'G+4', 'MRL gearless', '2024-03-15', 'UP/AG/123', 'Comprehensive', '2026-04-01', '2027-03-31', 36000, 12, 'Controller: Monarch']);
  ws.addRow(['Sharma Residency', '9876543210', 'Plot 12, Civil Lines', 'Agra', 'Lift B', 'Passenger', '8 persons', 'G+4', 'MRL gearless', '2024-03-15', '', 'Comprehensive', '2026-04-01', '2027-03-31', 36000, 12, '']);
  ws.getRow(1).font = { bold: true };
  ws.columns.forEach((c) => { c.width = 18; });
  const buf = await wb.xlsx.writeBuffer();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = 'Lift register template.xlsx'; document.body.appendChild(a); a.click(); a.remove();
}

function LiftImport({ lifts, onClose }) {
  const company = useSettings();
  const clients = useCol('clients');
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState(null);
  const read = async (file) => {
    setErr(''); setRows(null);
    try {
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const ws = wb.worksheets[0];
      // find the header row (within the first 5 rows) and map columns by their names
      let head = null, map = {};
      for (let r = 1; r <= Math.min(5, ws.rowCount) && !head; r++) {
        const m = {};
        ws.getRow(r).eachCell((c, i) => { const n = norm(cellVal(c)); const hit = COLS.find(([, label]) => norm(label) === n || n.startsWith(norm(label))); if (hit) m[hit[0]] = i; });
        if (m.client) { head = r; map = m; }
      }
      if (!head) throw new Error('Could not find the header row — the first row must have the column names from the template (at least “Client name”).');
      const out = [];
      for (let r = head + 1; r <= ws.rowCount; r++) {
        const row = ws.getRow(r); const rec = { row: r };
        COLS.forEach(([k]) => { const v = map[k] ? cellVal(row.getCell(map[k])) : ''; rec[k] = DATE_COLS.has(k) ? ymdOf(v) : v == null ? '' : String(v).trim(); });
        if (!rec.client) continue;
        out.push(rec);
      }
      if (!out.length) throw new Error('No rows with a client name found.');
      setRows(out);
    } catch (e) { setErr(e.message || String(e)); }
  };
  // what will happen to each row
  const plan = (rows || []).map((r) => {
    const ph = cleanPhone(r.phone).slice(-10);
    const c = (ph.length === 10 && clients.find((x) => cleanPhone(x.phone).slice(-10) === ph)) || clients.find((x) => norm(x.name) === norm(r.client));
    const dupe = c && lifts.find((l) => l.clientId === c.id && norm(l.name) === norm(r.name) && norm(l.address) === norm(r.address));
    const amc = r.amcEnd ? (r.amcStart || addDays(addMonths(r.amcEnd, -12), 1)) : '';
    return { ...r, client: r.client, clientObj: c || null, dupe, amcFrom: amc, problem: r.amcEnd && r.amcStart && r.amcStart > r.amcEnd ? 'AMC start is after AMC end' : '' };
  });
  const go1 = async () => {
    setBusy('Starting…');
    const made = { clients: 0, lifts: 0, amcs: 0, skipped: 0 };
    const newClients = {}; const amcGroups = {};
    try {
      for (const [i, r] of plan.entries()) {
        setBusy(`Row ${i + 1} of ${plan.length}…`);
        if (r.dupe || r.problem) { made.skipped++; continue; }
        let cid = r.clientObj?.id, cname = r.clientObj?.name || r.client;
        const key = norm(r.client) + '|' + cleanPhone(r.phone).slice(-10);
        if (!cid && newClients[key]) cid = newClients[key];
        if (!cid) {
          cid = await addQuiet('clients', { name: r.client, phone: r.phone, address: r.address, city: r.city, type: 'Residential', source: 'Lift register import' });
          newClients[key] = cid; made.clients++;
        }
        const code = 'DCL-' + String(await nextSerial('LIFTNO', 1)).padStart(4, '0');
        const tag = liftToken();
        const data = { clientId: cid, clientName: cname, name: r.name, address: r.address, city: r.city, type: r.type, capacity: r.capacity, stops: r.stops, drive: r.drive, installDate: r.installDate, licenceNo: r.licenceNo, notes: r.notes, code, tag, active: true, imported: true };
        const lid = await addQuiet('lifts', data);
        await setDoc('liftTags', tag, publicTag({ ...data, id: lid }, company), false);
        made.lifts++;
        if (r.amcEnd) {
          const gk = cid + '|' + r.amcFrom + '|' + r.amcEnd;
          (amcGroups[gk] ||= { clientId: cid, clientName: cname, siteAddress: addrLine(r.address, r.city), start: r.amcFrom, end: r.amcEnd, type: r.amcType || 'Comprehensive', value: num(r.amcValue), visitsPerYear: num(r.visits) || 12, liftIds: [], liftCodes: [] });
          amcGroups[gk].liftIds.push(lid); amcGroups[gk].liftCodes.push(code);
          if (num(r.amcValue) > amcGroups[gk].value) amcGroups[gk].value = num(r.amcValue);
        }
      }
      for (const g of Object.values(amcGroups)) {
        setBusy('Making AMC contracts…');
        const number = await nextNumber('AMC');
        await addQuiet('amcs', { ...g, number, lifts: g.liftIds.length, billing: 'Yearly', status: 'Active', imported: true });
        made.amcs++;
      }
      await audit('Imported', 'lifts', null, `${made.lifts} lifts, ${made.clients} new clients, ${made.amcs} AMCs from Excel`);
      setDone(made);
    } catch (e) { setErr('Stopped at an error: ' + (e.message || e) + '. Rows done so far are saved; import the file again — done lifts are skipped.'); }
    setBusy('');
  };
  return (
    <Modal title="Import lifts from Excel" onClose={busy ? () => {} : onClose} wide footer={<>
      <button className="btn ghost" onClick={templateFile}>Download template</button>
      <span className="spacer" />
      <button className="btn ghost" disabled={!!busy} onClick={onClose}>{done ? 'Close' : 'Cancel'}</button>
      {rows && !done && <button className="btn" disabled={!!busy || !plan.some((r) => !r.dupe && !r.problem)} onClick={go1}>{busy || `Import ${plan.filter((r) => !r.dupe && !r.problem).length} lifts`}</button>}
    </>}>
      {done ? <Note tone="green"><b>Done.</b> {done.lifts} lifts added{done.clients ? `, ${done.clients} new clients` : ''}{done.amcs ? `, ${done.amcs} AMC contracts` : ''}{done.skipped ? ` · ${done.skipped} rows skipped (already in the register or with a problem)` : ''}. Print their QR stickers from each lift, or from the client tab.</Note> : (<>
        <p className="muted small">One row per lift. Use the template’s column names in the first row; only <b>Client name</b> is required. Clients are matched by phone, then name — new ones are created. Rows with AMC dates become AMC contracts (lifts of the same client with the same AMC dates share one contract). Importing the same file again skips lifts already in the register.</p>
        <label className="btn ghost file-pick"><Icon k="clip" /> Choose Excel file (.xlsx)<input type="file" accept=".xlsx" hidden onChange={(e) => e.target.files[0] && read(e.target.files[0])} /></label>
        {err && <Note tone="red">{err}</Note>}
        {rows && (
          <div className="imp-wrap mt"><table className="mini-table imp-table"><thead><tr><th>Row</th><th>Client</th><th>Lift</th><th>Site</th><th>AMC</th><th /></tr></thead><tbody>
            {plan.map((r) => (
              <tr key={r.row} className={r.dupe || r.problem ? 'muted' : ''}>
                <td>{r.row}</td>
                <td>{r.client}{r.clientObj ? <div className="small muted">existing client</div> : <div className="small ok-text">new client</div>}</td>
                <td>{r.name || '—'}<div className="small muted">{[r.type, r.capacity, r.stops].filter(Boolean).join(' · ')}</div></td>
                <td className="small">{addrLine(r.address, r.city) || '—'}</td>
                <td className="small">{r.amcEnd ? `${fmtDate(r.amcFrom)} – ${fmtDate(r.amcEnd)}` : '—'}</td>
                <td className="small">{r.dupe ? <span className="muted">already in register ({r.dupe.code})</span> : r.problem ? <span className="danger-text">{r.problem}</span> : ''}</td>
              </tr>
            ))}
          </tbody></table></div>
        )}
      </>)}
    </Modal>
  );
}

/* Print many stickers at once: by client, or everything added recently */
function PrintPick({ lifts, onClose }) {
  const [by, setBy] = useState('recent');
  const [cid, setCid] = useState('');
  const [go2, setGo2] = useState(false);
  const clients = [...new Map(lifts.map((l) => [l.clientId, l.clientName])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  const cut = Date.now() - 7 * 86400000;
  const pick = by === 'recent' ? lifts.filter((l) => (l.createdAt || 0) >= cut) : by === 'client' ? lifts.filter((l) => l.clientId === cid) : lifts;
  if (go2) return <QrSticker lifts={[...pick].sort((a, b) => a.code.localeCompare(b.code))} onClose={onClose} />;
  return (
    <Modal title="Print QR stickers" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={!pick.length} onClick={() => setGo2(true)}>Print {pick.length} sticker{pick.length === 1 ? '' : 's'}</button></>}>
      <div className="chips">{[['recent', 'Added in the last 7 days'], ['client', 'One client'], ['all', 'All lifts']].map(([k, n]) => <button key={k} className={'chip' + (by === k ? ' on' : '')} onClick={() => setBy(k)}>{n}</button>)}</div>
      {by === 'client' && <Field label="Client"><Select options={clients.map(([value, label]) => ({ value, label }))} value={cid} onChange={(e) => setCid(e.target.value)} /></Field>}
      <p className="muted small">Two stickers fit across an A4 sheet. Print on sticker paper, or print and laminate.</p>
    </Modal>
  );
}
