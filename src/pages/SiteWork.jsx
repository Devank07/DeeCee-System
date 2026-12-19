import React, { useState } from 'react';
import { addDoc, updateDoc, postActivity, me } from '../data';
import { useCol, Modal, Field, act, Badge, Note, go } from '../ui';
import { Icon } from '../icons';
import { t } from '../i18n';
import { today, fmtDateTime, compressImage, mapsLink } from '../utils';
import { INSTALL_STEPS } from '../constants';

/* ================= SITE WORK (technician phone) =================
   - Next step: one big button that says what to do now on this site
   - Reached / Left site: who was on site and when (with location)
   - Report a problem: material short, site not ready, need help… → the office sees it at once, and it becomes the day's delay reason */

export const PROBLEMS = [
  { k: 'material', label: 'Material short / damaged', delay: 'Material short / not arrived', roles: ['projects', 'stores'] },
  { k: 'site', label: 'Site not ready', delay: 'Site not ready (civil work)', roles: ['projects', 'sales'] },
  { k: 'power', label: 'No power at site', delay: 'No power at site', roles: ['projects', 'sales'] },
  { k: 'client', label: 'Client not available / asked to stop', delay: 'Client asked to stop', roles: ['projects', 'sales', 'service'] },
  { k: 'help', label: 'Need technical help', delay: '', roles: ['projects', 'service'] },
  { k: 'safety', label: 'Safety issue', delay: 'Other', roles: ['projects', 'service'] },
  { k: 'other', label: 'Other problem', delay: 'Other', roles: ['projects', 'service'] },
];
export const problemOf = (k) => PROBLEMS.find((x) => x.k === k) || PROBLEMS[PROBLEMS.length - 1];

function here() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition((x) => resolve({ lat: x.coords.latitude, lng: x.coords.longitude, acc: Math.round(x.coords.accuracy) }), () => resolve(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
  });
}

/* ---- Report a problem ---- */
export function ProblemButton({ p, v, teamId, name }) {
  const [open, setOpen] = useState(false);
  return <>
    <button className="btn wide danger-soft" onClick={() => setOpen(true)}><Icon k="alert" /> {t('Report a problem')}</button>
    {open && <ReportProblem p={p} v={v} teamId={teamId} name={name} onClose={() => setOpen(false)} />}
  </>;
}

function ReportProblem({ p, v, teamId, name, onClose }) {
  const [k, setK] = useState(null);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const src = p || v;
  const send = () => act(async () => {
    if (!k) throw new Error(t('Pick what the problem is'));
    if (k === 'other' && !note.trim()) throw new Error(t('Write what the problem is'));
    setBusy(true);
    const pr = problemOf(k);
    const loc = await here();
    await addDoc('siteIssues', {
      type: k, label: pr.label, delay: pr.delay, note: note.trim(), photo: photo || null, status: 'Open', date: today(), at: Date.now(),
      by: name || me()?.name || '', projectId: p?.id || v?.projectId || null, visitId: v?.id || null, clientId: src.clientId || null,
      clientName: src.clientName || '', siteAddress: src.siteAddress || '', projectCode: p?.code || '', jobTitle: v?.title || '',
      teamId: src.teamId || teamId || null, teamName: src.teamName || '', ...(loc ? { loc } : {}),
    });
    if (p?.id || v?.projectId) await postActivity({ projectId: p?.id || v.projectId, clientId: src.clientId, text: `Problem reported from site: ${pr.label}${note.trim() ? ' — ' + note.trim() : ''} (${name || ''})`, visibleToClient: false, teamId: src.teamId || teamId || null, kind: 'site' });
    onClose();
  }, t('Sent — the office has been told')).finally(() => setBusy(false));
  return (
    <Modal title={t('Report a problem')} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>{t('Cancel')}</button><button className="btn" disabled={busy} onClick={send}>{busy ? t('Sending…') : t('Send to office')}</button></>}>
      <div className="prob-grid">
        {PROBLEMS.map((x) => <button key={x.k} type="button" className={'prob-btn' + (k === x.k ? ' on' : '')} onClick={() => setK(x.k)}>{t(x.label)}</button>)}
      </div>
      <Field label={t('Details (optional)')}><textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('e.g. 2 landing doors missing, rail bracket bent')} /></Field>
      <div className="row gap">
        <label className="btn ghost sm"><Icon k="camera" /> {photo ? t('Change photo') : t('Add photo')}<input type="file" accept="image/*" capture="environment" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhoto(await compressImage(f, 1200, 0.6)); }} /></label>
        {photo && <img src={photo} alt="" className="prob-thumb" />}
      </div>
    </Modal>
  );
}

// open problems on this site / job, for the technician to see that it was sent and what the office said
export function MyProblems({ projectId, visitId, teamId }) {
  const all = useCol('siteIssues', [[visitId ? 'visitId' : 'projectId', '==', visitId || projectId], ...(teamId ? [['teamId', '==', teamId]] : [])], !!(visitId || projectId));
  const open = all.filter((x) => x.status === 'Open' || (x.resolvedAt && Date.now() - x.resolvedAt < 3 * 86400000)).sort((a, b) => b.at - a.at);
  if (!open.length) return null;
  return (
    <div className="prob-list">
      {open.map((x) => <div key={x.id} className={'prob-item ' + (x.status === 'Open' ? 'open' : 'done')}>
        <b>{t(x.label)}</b> <Badge tone={x.status === 'Open' ? 'red' : 'green'}>{x.status === 'Open' ? t('Waiting for office') : t('Sorted')}</Badge>
        <div className="muted small">{fmtDateTime(x.at)} · {x.by}{x.note ? ' — ' + x.note : ''}</div>
        {x.reply && <div className="small"><b>{t('Office')}:</b> {x.reply}</div>}
      </div>)}
    </div>
  );
}

/* ---- Office: problems on a client tab, with "Sorted" ---- */
export function SiteProblemsCard({ projectId, canAct }) {
  const all = useCol('siteIssues', [['projectId', '==', projectId]]);
  const [show, setShow] = useState(false);
  const open = all.filter((x) => x.status === 'Open').sort((a, b) => b.at - a.at);
  const done = all.filter((x) => x.status !== 'Open').sort((a, b) => b.at - a.at);
  if (!all.length) return null;
  return (
    <div className="card">
      <div className="card-head"><h2 className="card-title">Problems from site {open.length > 0 && <Badge tone="red">{open.length} open</Badge>}</h2>
        {done.length > 0 && <button className="btn ghost sm" onClick={() => setShow(!show)}>{show ? 'Hide sorted' : `Sorted (${done.length})`}</button>}</div>
      <div className="card-body">
        {[...open, ...(show ? done : [])].map((x) => <ProblemRow key={x.id} x={x} canAct={canAct} />)}
        {!open.length && !show && <p className="muted small">No open problems.</p>}
      </div>
    </div>
  );
}

export function ProblemRow({ x, canAct }) {
  const [reply, setReply] = useState('');
  const resolve = () => act(async () => {
    await updateDoc('siteIssues', x.id, { status: 'Sorted', resolvedAt: Date.now(), resolvedBy: me()?.name || '', reply: reply.trim() });
    if (x.projectId) await postActivity({ projectId: x.projectId, clientId: x.clientId, text: `Site problem sorted: ${x.label}${reply.trim() ? ' — ' + reply.trim() : ''}`, visibleToClient: false, teamId: x.teamId || null, kind: 'site' });
  }, 'Marked sorted — the site team sees it');
  return (
    <div className={'prob-item ' + (x.status === 'Open' ? 'open' : 'done')}>
      <div className="row between wrap"><b>{x.label}</b><span className="muted small">{fmtDateTime(x.at)} · {x.by}{x.teamName ? ' · ' + x.teamName : ''}</span></div>
      {x.note && <div className="small">{x.note}</div>}
      {x.jobTitle && <div className="muted small">Job: {x.jobTitle}</div>}
      {x.photo && <a href={x.photo} target="_blank" rel="noreferrer"><img src={x.photo} alt="" className="prob-thumb" /></a>}
      {x.loc && <a className="small" href={mapsLink(`${x.loc.lat},${x.loc.lng}`)} target="_blank" rel="noreferrer">Where it was sent from</a>}
      {x.status === 'Open' && canAct ? (
        <div className="row gap wrap" style={{ marginTop: 6 }}><input value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Reply to the site team (optional)" style={{ flex: 1, minWidth: 180 }} /><button className="btn sm" onClick={resolve}>Sorted</button></div>
      ) : x.status !== 'Open' && <div className="muted small">Sorted {fmtDateTime(x.resolvedAt)} by {x.resolvedBy}{x.reply ? ' — ' + x.reply : ''}</div>}
    </div>
  );
}

/* ---- Reached / Left site ---- */
export function Presence({ p, teamId, staffId, name }) {
  const logs = useCol('siteLog', [['projectId', '==', p.id], ['date', '==', today()], ...(teamId ? [['teamId', '==', teamId]] : [])]);
  const mine = logs.filter((x) => x.staffId === staffId).sort((a, b) => a.at - b.at);
  const last = mine[mine.length - 1];
  const onSite = last?.type === 'arrive';
  const [busy, setBusy] = useState(false);
  const mark = (type) => act(async () => {
    setBusy(true);
    const loc = await here();
    await addDoc('siteLog', { projectId: p.id, clientId: p.clientId || null, clientName: p.clientName || '', teamId: p.teamId || teamId || null, staffId: staffId || null, name: name || '', type, date: today(), at: Date.now(), ...(loc ? { loc } : {}) });
  }, type === 'arrive' ? t('Marked: reached site') : t('Marked: left site')).finally(() => setBusy(false));
  const others = Object.values(logs.reduce((m, x) => { if (x.staffId !== staffId) m[x.staffId] = x; return m; }, {})).filter((x) => x.type === 'arrive');
  if (!staffId) return null;
  return (
    <div className="presence">
      {onSite
        ? <button className="btn wide ghost" disabled={busy} onClick={() => mark('leave')}><Icon k="logout" /> {t('Left site')} <span className="muted small">({t('here since')} {new Date(last.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })})</span></button>
        : <button className="btn wide green" disabled={busy} onClick={() => mark('arrive')}><Icon k="pin" /> {t('Reached site')}{last ? <span className="muted small"> ({t('left')} {new Date(last.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })})</span> : null}</button>}
      {others.length > 0 && <p className="muted small">{t('Also on site')}: {others.map((x) => x.name).join(', ')}</p>}
    </div>
  );
}

// office: who was on site today
export function OnSiteToday({ projectId }) {
  const logs = useCol('siteLog', [['projectId', '==', projectId], ['date', '==', today()]]);
  if (!logs.length) return null;
  const by = {};
  [...logs].sort((a, b) => a.at - b.at).forEach((x) => { const r = (by[x.staffId] ||= { name: x.name, in: null, out: null }); if (x.type === 'arrive') { r.in = r.in || x.at; r.out = null; } else r.out = x.at; });
  const tm = (ms) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return <Note tone="blue"><b>On site today:</b> {Object.values(by).map((r) => `${r.name} ${r.in ? tm(r.in) : '?'}–${r.out ? tm(r.out) : 'now'}`).join(' · ')}</Note>;
}

/* ---- Next step: what to do now on this site ---- */
export function nextStep(p, diaryToday) {
  const ms = p.material?.status;
  const dispatched = ['Dispatched', 'Delivered'].includes(ms);
  if (p.handoverAt) return { text: t('Handed over'), sub: t('Nothing more to do on this site'), done: true };
  if (p.site?.status !== 'Ready') return { text: t('Report site status'), sub: t('Is the shaft, pit and power ready for installation?'), action: 'site' };
  if (ms === 'Dispatched') return { text: t('Material received at site?'), sub: t('Tap when the material reaches the site'), action: 'received' };
  if (!dispatched) return p.material?.requested
    ? { text: t('Waiting for material'), sub: `${t('Material')}: ${t(ms || 'Requested')}${p.material?.neededBy ? ' · ' + t('needed by') + ' ' + p.material.neededBy : ''}`, wait: true }
    : { text: t('Request material'), sub: t('The site is ready — ask the office to send the material'), action: 'request' };
  const steps = p.install?.steps || {};
  const next = INSTALL_STEPS.find((s) => !steps[s]);
  if (next) {
    if (!diaryToday && new Date().getHours() >= 16) return { text: t('Fill today’s diary'), sub: t('Men, hours, work done and any delay'), action: 'diary' };
    return { text: `${t('Installation')}: ${t(next)}`, sub: `${t('Step')} ${INSTALL_STEPS.indexOf(next) + 1} ${t('of')} ${INSTALL_STEPS.length} · ${t('tick it when done')}`, action: 'install' };
  }
  if (!diaryToday) return { text: t('Fill today’s diary'), sub: t('Men, hours, work done and any delay'), action: 'diary' };
  return { text: t('Installation complete'), sub: t('The office will plan the handover'), done: true };
}

export function NextStepCard({ step, onAction }) {
  return (
    <div className={'next-step' + (step.done ? ' done' : step.wait ? ' wait' : '')}>
      <span className="muted small">{t('Next step')}</span>
      <b>{step.text}</b>
      {step.sub && <span className="small muted">{step.sub}</span>}
      {step.action && <button className="btn wide" onClick={() => onAction(step.action)}>{step.action === 'received' ? t('✓ Material received at site') : step.text}</button>}
    </div>
  );
}

// "Route for today": Google Maps through today's jobs and sites
export function routeLink(addrs) {
  const stops = [...new Set(addrs.filter(Boolean))].slice(0, 9);
  return stops.length ? 'https://www.google.com/maps/dir/' + stops.map((a) => encodeURIComponent(a)).join('/') : null;
}
export { go };
