import { reportsUnder } from '../org';
import { Icon } from '../icons';
// Team tools: tasks between staff, leave requests, salary slips, monthly performance.
import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDoc, useCol, PageHeader, Card, Badge, Modal, Field, Select, useForm, act, go, Empty, DataTable, Tabs, PrintFrame, useSettings, Stat, Note, SignaturePad, WaIcon, PhotoViewer } from '../ui';
import { addDoc, updateDoc, setDoc, deleteDoc, getOne, me, nextNumber } from '../data';
import { today, addDays, fmtDate, fmtDateTime, num, inr, daysUntil, amountInWords, mapsLink, compressImage, addrLine } from '../utils';
import { COMPANY_DEFAULTS } from '../proposal';
import { Letterhead } from './HandoverPack';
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

/* ================= TASKS (tickets) ================= */
export default function Tasks({ user, params }) {
  const admin = isAdminU(user);
  const tasks = useCol('tasks');
  const staffAll = useCol('staff');
  const repeats = useCol('taskRepeats');
  const myTeam = reportsUnder(user.staffId, staffAll);
  const [view, setView] = useState(params[0] === 'by-me' ? 'by-me' : params[0] === 'team' ? 'team' : params[0] === 'all' && admin ? 'all' : params[0] === 'repeat' ? 'repeat' : 'mine');
  const [state, setState] = useState('active'); // active | check | closed
  const [form, setForm] = useState(null);
  const [open, setOpen] = useState(params[1] || null);
  const lists = {
    mine: tasks.filter((x) => mine(x, user)),
    'by-me': tasks.filter((x) => x.byUid === user.id),
    team: tasks.filter((x) => myTeam.has(x.assigneeStaffId)),
    all: tasks,
  };
  const inState = (x) => (state === 'active' ? isActive(x) : state === 'check' ? x.status === 'Done' && !x.cancelled : x.status === 'Closed' || x.cancelled);
  const rows = (lists[view] || []).filter(inState).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || (b.createdAt || 0) - (a.createdAt || 0));
  const myOpen = lists.mine.filter(isActive);
  const toCheck = lists['by-me'].filter((x) => x.status === 'Done' && !x.cancelled);
  const openTicket = tasks.find((x) => x.id === open);
  const seeLoad = admin || myTeam.size > 0;
  const myRepeats = repeats.filter((r) => admin || r.byUid === user.id);
  return (
    <div className="page">
      <PageHeader title="Tasks" sub="Tickets for daily work: client, address, who does it — and their report when it's done" actions={<button className="btn" onClick={() => setForm({})}>+ New ticket</button>} />
      <div className="stats">
        <Stat label="My open tickets" value={myOpen.length} tone={myOpen.some(isLate) ? 'red' : ''} sub={`${myOpen.filter(isLate).length} overdue`} onClick={() => { setView('mine'); setState('active'); }} />
        <Stat label="Done — waiting for my check" value={toCheck.length} tone={toCheck.length ? 'green' : ''} sub="Read the report and close" onClick={() => { setView('by-me'); setState('check'); }} />
        <Stat label="Given by me, still open" value={lists['by-me'].filter(isActive).length} sub={`${lists['by-me'].filter(isLate).length} overdue`} onClick={() => { setView('by-me'); setState('active'); }} />
      </div>
      {seeLoad && <Workload tasks={admin ? tasks : lists.team} />}
      <div className="row between wrap">
        <Tabs value={view} onChange={setView} tabs={[{ key: 'mine', label: `For me (${myOpen.length})` }, { key: 'by-me', label: 'Given by me' }, ...(myTeam.size ? [{ key: 'team', label: 'My team' }] : []), ...(admin ? [{ key: 'all', label: 'Everyone' }] : []), { key: 'repeat', label: `Repeating (${myRepeats.filter((r) => r.active !== false).length})` }]} />
        {view !== 'repeat' && <div className="chips">
          {[['active', 'Open'], ['check', `Done — to check${view === 'by-me' && toCheck.length ? ' (' + toCheck.length + ')' : ''}`], ['closed', 'Closed']].map(([k, n]) => <button key={k} className={'chip' + (state === k ? ' on' : '')} onClick={() => setState(k)}>{n}</button>)}
        </div>}
      </div>
      {view === 'repeat' ? <RepeatList rows={myRepeats} /> : (
        <Card pad={false}>
          {rows.length === 0 ? <Empty icon="tasks" title={state === 'active' ? 'No open tickets' : state === 'check' ? 'Nothing waiting for a check' : 'No closed tickets'}>{state === 'active' ? 'Give work with “+ New ticket”: client, address, who does it and what.' : ''}</Empty>
            : <TaskList rows={rows} user={user} onOpen={(x) => setOpen(x.id)} showWho={view !== 'mine'} />}
        </Card>
      )}
      {form && <TaskForm initial={form} user={user} onClose={() => setForm(null)} />}
      {openTicket && <TicketView x={openTicket} user={user} onClose={() => setOpen(null)} onEdit={(x) => { setOpen(null); setForm(x); }} />}
    </div>
  );
}

/* Today per person: how loaded everyone is before you give more work */
function Workload({ tasks }) {
  const t0 = today();
  const by = {};
  tasks.filter(isActive).forEach((x) => {
    const k = x.assigneeName || '—';
    const r = (by[k] ||= { name: k, open: 0, today: 0, late: 0, started: 0 });
    r.open++; if (x.due === t0) r.today++; if (isLate(x)) r.late++; if (x.status === 'In progress') r.started++;
  });
  const rows = Object.values(by).sort((a, b) => b.late - a.late || b.open - a.open);
  if (!rows.length) return null;
  return (
    <Card title="Today per person" className="workload">
      <div className="wl-grid">{rows.map((r) => (
        <div key={r.name} className={'wl' + (r.late ? ' late' : '')}>
          <b>{r.name}</b>
          <span>{r.open} open{r.today ? ` · ${r.today} due today` : ''}{r.started ? ` · ${r.started} started` : ''}</span>
          {r.late > 0 && <span className="danger-text">{r.late} overdue</span>}
        </div>
      ))}</div>
    </Card>
  );
}

export function TaskList({ rows, user, onOpen, showWho, compact }) {
  const [view, setView] = useState(null);
  const pick = (x) => (onOpen ? onOpen(x) : setView(x.id));
  const cur = rows.find((x) => x.id === view);
  return (<>
    <ul className="task-list ticket-list">{rows.map((x) => (
      <li key={x.id} className={(x.status === 'Closed' || x.cancelled ? 'done ' : '') + (isLate(x) ? 'late' : '')} onClick={() => pick(x)}>
        <div className="grow">
          <div className="tk-top"><span className="tk-no">{x.number || 'Task'}</span><Badge tone={x.cancelled ? 'grey' : TONE[x.status || 'Open']}>{t(statusLabel(x))}</Badge>{x.type && x.type !== 'General' && <span className="tk-type">{x.type}</span>}{x.priority === 'High' && <Badge tone="red">{t('Urgent')}</Badge>}{x.repeatId && <span className="tk-type">{t('Repeating')}</span>}</div>
          <b>{x.title}</b>
          {(x.clientName || x.address) && <div className="small">{x.clientName}{x.address ? <span className="muted"> · {x.address}</span> : null}</div>}
          <div className="muted small">
            {x.due && <span className={isLate(x) ? 'danger-text' : ''}>{x.due === today() ? t('Today') : daysUntil(x.due) === 1 ? t('Tomorrow') : fmtDate(x.due)}{isLate(x) ? ` (${-daysUntil(x.due)}d late)` : ''}</span>}
            {showWho && <> · {t('for')} <b>{x.assigneeName}</b></>}{!compact && x.byName && x.byUid !== user.id && <> · {t('from')} {x.byName}</>}
            {x.checklist?.length > 0 && <> · {x.checklist.filter((c) => c.done).length}/{x.checklist.length} {t('steps')}</>}
          </div>
          {x.status === 'Done' && x.report && <div className="small tk-report">{x.report}</div>}
        </div>
        <span className="chev">›</span>
      </li>
    ))}</ul>
    {cur && <TicketView x={cur} user={user} onClose={() => setView(null)} />}
  </>);
}

/* One ticket: details, what happened, and the next action for whoever is looking */
export function TicketView({ x, user, onClose, onEdit }) {
  const [doing, setDoing] = useState(null); // complete | reopen | report
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const assignee = mine(x, user);
  const manage = canManage(x, user);
  const start = async () => {
    setBusy(true);
    const loc = await here();
    await act(() => updateDoc('tasks', x.id, { status: 'In progress', startedAt: Date.now(), ...(loc ? { startLoc: loc } : {}), history: [...(x.history || []), step(loc ? 'Started the work (location saved)' : 'Started the work (no location)')] }, x.number || x.title), t('Started'));
    setBusy(false);
  };
  const closeT = () => act(() => updateDoc('tasks', x.id, { status: 'Closed', closedAt: Date.now(), closedBy: me()?.name || '', history: [...(x.history || []), step('Checked and closed')] }, x.number || x.title), 'Ticket closed').then(onClose);
  const cancel = () => act(() => updateDoc('tasks', x.id, { status: 'Closed', cancelled: true, closedAt: Date.now(), history: [...(x.history || []), step('Cancelled')] }, x.number || x.title), 'Ticket cancelled').then(onClose);
  if (doing === 'complete') return <CompleteTicket x={x} onClose={() => setDoing(null)} onDone={onClose} />;
  if (doing === 'reopen') return <ReopenTicket x={x} onClose={() => setDoing(null)} onDone={onClose} />;
  if (doing === 'report') return <TicketReport x={x} onClose={() => setDoing(null)} />;
  const phone = x.phone;
  const hasReport = ['Done', 'Closed'].includes(x.status) && x.report && !x.cancelled;
  return (
    <Modal title={<>{x.number || 'Task'} <Badge tone={x.cancelled ? 'grey' : TONE[x.status || 'Open']}>{t(statusLabel(x))}</Badge></>} onClose={onClose} footer={<>
      {manage && isActive(x) && <button className="btn ghost danger" onClick={cancel}>{t('Cancel ticket')}</button>}
      {manage && isActive(x) && onEdit && <button className="btn ghost" onClick={() => onEdit(x)}>Edit</button>}
      {hasReport && <button className="btn ghost" onClick={() => setDoing('report')}><WaIcon /> {t('Send report')}</button>}
      <span className="spacer" />
      {assignee && (x.status || 'Open') === 'Open' && <button className="btn ghost" disabled={busy} onClick={start}>{busy ? t('Getting your location…') : t('Start work')}</button>}
      {assignee && isActive(x) && <button className="btn" onClick={() => setDoing('complete')}>{t('Complete & report')}</button>}
      {manage && x.status === 'Done' && <><button className="btn ghost" onClick={() => setDoing('reopen')}>{t('Send back')}</button><button className="btn" onClick={closeT}>Close ticket</button></>}
      {manage && x.status === 'Closed' && !x.cancelled && <button className="btn ghost" onClick={() => setDoing('reopen')}>Reopen</button>}
      {!assignee && !manage && <button className="btn ghost" onClick={onClose}>{t('Close')}</button>}
    </>}>
      {x.type && x.type !== 'General' && <div className="tk-type big">{x.type}</div>}
      <h3 className="tk-title">{x.title}</h3>
      {x.notes && <p className="pre">{x.notes}</p>}
      {x.reopenNote && isActive(x) && <Note tone="amber"><b>{t('Sent back')}:</b> {x.reopenNote}</Note>}
      <dl className="dl">
        {x.clientName && <><dt>{t('Client')}</dt><dd><b>{x.clientName}</b>{x.projectId && <> · <a href={'#/orders/' + x.projectId}>{t('open client tab')}</a></>}{x.complaintId && <> · <a href={'#/service/complaints/' + x.complaintId}>{t('complaint')}</a></>}</dd></>}
        {x.address && <><dt>{t('Address')}</dt><dd>{x.address} · <a href={mapsLink(x.address)} target="_blank" rel="noreferrer"><Icon k="compass" size={13} /> {t('Navigate')}</a></dd></>}
        {phone && <><dt>{t('Phone')}</dt><dd><a href={'tel:' + phone}><Icon k="phone" size={13} /> {phone}</a></dd></>}
        <dt>{t('Assigned to')}</dt><dd>{x.assigneeName}</dd>
        <dt>{t('Given by')}</dt><dd>{x.byName || '—'}{x.createdAt ? ' · ' + fmtDateTime(x.createdAt) : ''}</dd>
        {x.due && <><dt>{t('Due')}</dt><dd className={isLate(x) ? 'danger-text' : ''}>{fmtDate(x.due)}</dd></>}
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

function CompleteTicket({ x, onClose, onDone }) {
  const [report, setReport] = useState('');
  const [photos, setPhotos] = useState([]);
  const [list, setList] = useState(() => (x.checklist || []).map((c) => ({ ...c })));
  const [sign, setSign] = useState(null);
  const [signing, setSigning] = useState(false);
  const [signedBy, setSignedBy] = useState('');
  const [noSign, setNoSign] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState(null);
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
    await act(() => updateDoc('tasks', x.id, {
      status: 'Done', report: report.trim(), photos, checklist: list, doneAt: Date.now(), doneBy: me()?.name || '', ...(loc ? { doneLoc: loc } : {}),
      ...(sign ? { signature: sign, signedBy: signedBy.trim() } : {}), ...(!sign && noSign.trim() ? { noSignReason: noSign.trim() } : {}),
      history: [...(x.history || []), step('Completed: ' + report.trim())],
    }, x.number || x.title), t('Completed — sent to') + ' ' + (x.byName || '')).then(onDone).catch(() => {});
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
      title: f.title.trim(), clientName: (f.clientName || '').trim(), address: (f.address || '').trim(), phone: (f.phone || '').trim(), assigneeName: s.name,
      checklist: String(steps || '').split('\n').map((x) => x.trim()).filter(Boolean).map((t2) => ({ t: t2, done: !!old.get(t2) })), needPhoto: !!f.needPhoto, needSign: !!f.needSign,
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
        <Field label="Priority"><Select options={['Normal', 'High']} placeholder={false} {...bind('priority')} /></Field>
        {!f.id && <Field label="Repeat"><Select options={Object.entries(REPEATS).map(([value, label]) => ({ value, label }))} placeholder={false} {...bind('repeat')} /></Field>}
        <Field label="Steps to tick (one per line)" span={2} hint={y && y.name !== 'General' ? `From the “${y.name}” type — change for this ticket if needed` : 'Optional'}><textarea rows={3} {...bind('steps')} placeholder="Each step the worker must tick, on its own line" /></Field>
      </div>
      <div className="row gap wrap">
        <label className="check"><input type="checkbox" checked={!!f.needPhoto} onChange={(e) => setF((s) => ({ ...s, needPhoto: e.target.checked }))} /> Photo required to complete</label>
        <label className="check"><input type="checkbox" checked={!!f.needSign} onChange={(e) => setF((s) => ({ ...s, needSign: e.target.checked }))} /> Client signature required</label>
      </div>
      {!staff.length && <p className="muted small">Add people in Staff & Teams first.</p>}
    </Modal>
  );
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
            <div className="small">{REPEATS[r.every]} · for <b>{r.assigneeName}</b> · last made {fmtDate(r.lastDate)}{r.active === false ? ' · paused' : ''}</div></div>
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
  else if (r.every === 'monthly') d.setMonth(d.getMonth() + 1);
  else return null;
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
      ran.current.add(r.id + next);
      try {
        const id = `rep_${r.id}_${next}`;
        const exists = await getOne('tasks', id).catch(() => null);
        if (!exists) {
          const { id: _i, every, startDate, lastDate, active, createdAt, createdBy, createdByName, updatedAt, updatedBy, ...tpl } = r;
          await createTicket({ ...tpl, due: next, repeatId: r.id, checklist: (r.checklist || []).map((c) => ({ t: c.t, done: false })) }, user, id);
        }
        await updateDoc('taskRepeats', r.id, { lastDate: next }, r.title);
      } catch { /* try again next time */ }
    });
  }, [reps]);
  return null;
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
  const tasks = useCol('tasks');
  const projects = useCol('projects');
  const visits = useCol('visits', [['date', '>=', from], ['date', '<=', to]]);
  const diary = useCol('diary', [['date', '>=', from], ['date', '<=', to]]);
  const inMonth = (ms) => ms && new Date(ms).toISOString().slice(0, 7) === month;
  const rows = useMemo(() => staff.map((s) => {
    const a = att.filter((x) => x.staffId === s.id);
    const myTasks = tasks.filter((x) => x.assigneeStaffId === s.id && (x.due || '').slice(0, 7) === month && !x.cancelled);
    const doneT = myTasks.filter((x) => x.status === 'Done');
    const onTime = doneT.filter((x) => !x.due || new Date(x.doneAt).toISOString().slice(0, 10) <= x.due);
    const enq = projects.filter((p) => p.salesBy === s.id && inMonth(p.createdAt));
    const won = projects.filter((p) => p.salesBy === s.id && inMonth(p.orderConfirmedAt));
    const jobs = visits.filter((v) => v.status === 'Done' && (v.doneBy === s.name || (s.teamId && v.teamId === s.teamId)));
    const days = diary.filter((d) => d.by === s.name);
    return {
      id: s.id, name: s.name, department: s.department, present: a.filter((x) => x.status === 'P').length + a.filter((x) => x.status === 'H').length * 0.5, leave: a.filter((x) => x.status === 'L').length, absent: a.filter((x) => x.status === 'A').length,
      tasks: myTasks.length, tasksDone: doneT.length, onTime: doneT.length ? Math.round((onTime.length / doneT.length) * 100) : null, overdue: myTasks.filter(isLate).length,
      enquiries: enq.length, won: won.length, wonValue: won.reduce((x, p) => x + num(p.contractValue), 0), jobs: jobs.length, diary: days.length,
    };
  }), [staff, att, tasks, projects, visits, diary, month]);
  return (
    <Card title={<span className="row gap">Monthly performance <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></span>} pad={false}>
      <DataTable csvName={'performance-' + month} rows={rows} searchable initialSort={{ key: 'name' }}
        columns={[
          { key: 'name', label: 'Staff', render: (r) => <><b>{r.name}</b><div className="muted small">{r.department}</div></>, csv: (r) => r.name },
          { key: 'present', label: 'Present', align: 'r', render: (r) => <>{r.present}{r.absent ? <span className="danger-text small"> · {r.absent} A</span> : ''}{r.leave ? <span className="muted small"> · {r.leave} L</span> : ''}</>, sortValue: (r) => r.present, csv: (r) => r.present },
          { key: 'tasksDone', label: 'Tasks done', align: 'r', render: (r) => (r.tasks ? <>{r.tasksDone}/{r.tasks}{r.overdue ? <span className="danger-text small"> · {r.overdue} late</span> : ''}</> : '—'), sortValue: (r) => r.tasksDone, csv: (r) => `${r.tasksDone}/${r.tasks}` },
          { key: 'onTime', label: 'On time', align: 'r', render: (r) => (r.onTime === null ? '—' : <Badge tone={r.onTime >= 80 ? 'green' : r.onTime >= 50 ? 'amber' : 'red'}>{r.onTime}%</Badge>), sortValue: (r) => r.onTime ?? -1, csv: (r) => r.onTime ?? '' },
          { key: 'enquiries', label: 'Enquiries', align: 'r', value: (r) => r.enquiries || '—', sortValue: (r) => r.enquiries },
          { key: 'won', label: 'Orders won', align: 'r', render: (r) => (r.won ? <>{r.won}<div className="muted small">{inr(r.wonValue)}</div></> : '—'), sortValue: (r) => r.wonValue, csv: (r) => `${r.won} (${r.wonValue})` },
          { key: 'jobs', label: 'Jobs done', align: 'r', value: (r) => r.jobs || '—', sortValue: (r) => r.jobs },
          { key: 'diary', label: 'Diary days', align: 'r', value: (r) => r.diary || '—', sortValue: (r) => r.diary },
        ]} />
      <p className="muted small" style={{ padding: '8px 16px' }}>Jobs done counts completed field jobs of the person's team. Orders won and enquiries use the salesperson on the client tab.</p>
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
