import React, { useState } from 'react';
import { addDoc, updateDoc, postActivity, me, getOne } from '../data';
import { useCol, Modal, Field, act, Badge, Note, go, PhotoUploader, PhotoGrid, SignaturePad } from '../ui';
import { Icon } from '../icons';
import { t } from '../i18n';
import { today, fmtDateTime, compressImage, mapsLink } from '../utils';
import { STAGES, CIVIL_WORK, SITE_WORK, stageDone, siteWorkDone, sent, matStatus, matOf, phaseDone, installComplete } from '../installPlan';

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
  if (p.handoverAt) return { text: t('Handed over'), sub: t('Nothing more to do on this site'), done: true };
  if (p.site?.status !== 'Ready') return { text: t('Report site status'), sub: t('Is the shaft, pit and power ready for installation?'), action: 'site' };
  const late = !diaryToday && new Date().getHours() >= 16;
  const diary = { text: t('Fill today’s diary'), sub: t('Men, hours, work done and any delay'), action: 'diary' };
  const matStep = (phase) => {
    const st = matStatus(p, phase); const m = matOf(p, phase);
    const name = phase === 2 ? t('Dispatch 2 (cabin and the rest)') : t('Dispatch 1 (door frames, motor, guide rails)');
    if (st === 'Dispatched') return { text: t('Material received at site?'), sub: name + ' — ' + t('tap when it reaches the site'), action: phase === 2 ? 'received2' : 'received' };
    if (st === 'Delivered') return null;
    return m.requested
      ? { text: t('Waiting for material'), sub: `${name}: ${t(st)}${m.neededBy ? ' · ' + t('needed by') + ' ' + m.neededBy : ''}`, wait: true }
      : { text: t('Request material') + ' — ' + (phase === 2 ? t('Dispatch 2') : t('Dispatch 1')), sub: name, action: phase === 2 ? 'request2' : 'request' };
  };
  const stageStep = (s) => ({ text: `${t('Stage')} ${s.n}: ${t(s.label)}`, sub: t('Tick it in “Update installation” when done'), action: 'install' });
  // phase 1
  if (!sent(p, 1)) return matStep(1);
  const s1 = STAGES.filter((s) => s.phase === 1).find((s) => !stageDone(p, s.k));
  if (matStatus(p, 1) === 'Dispatched' && !s1) return matStep(1);
  if (s1) return late ? diary : matStatus(p, 1) === 'Dispatched' && s1.n === 1 ? matStep(1) : stageStep(s1);
  // client & civil work, and dispatch 2 can be asked for meanwhile
  const sw = siteWorkDone(p);
  if (!sent(p, 2)) {
    if (!matOf(p, 2).requested && sw.all) return matStep(2);
    if (!sw.all) return { text: t('Client & civil work'), sub: `${sw.count} ${t('of')} ${sw.total} ${t('checked')} · ${t('pending')}: ${sw.pending.slice(0, 3).map((x) => t(x)).join(', ')}${sw.pending.length > 3 ? '…' : ''}`, action: 'install' };
    return matStep(2);
  }
  if (matStatus(p, 2) === 'Dispatched') return matStep(2);
  const s2 = STAGES.filter((s) => s.phase === 2).find((s) => !stageDone(p, s.k));
  if (s2) return late ? diary : stageStep(s2);
  if (!diaryToday && !installComplete(p)) return diary;
  if (p.install?.handover) return { text: t('Handed over on site'), sub: t('Waiting for the office to confirm'), done: true };
  return { text: `${t('Stage')} 7: ${t('Hand over to the client')}`, sub: t('Checks, photos, stickers and the client’s signature'), action: 'handover' };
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

/* ---- Handover from the phone ----
   When every installation step is done, the site team hands over on the spot: checklist, photos, lift stickers
   scanned, client's name and signature. Saved on the order (install.handover); the office confirms the handover. */
export const HANDOVER_CHECKS = [
  'Lift tested on every floor — levelling OK',
  'Door locks and safety interlocks tested',
  'ARD / emergency rescue tested',
  'Alarm, intercom and emergency light work',
  'Car, shaft and machine area cleaned',
  'Client shown how to use the lift and the rescue procedure',
  'Keys, manual and emergency key handed over',
  'QR stickers fixed in every car',
];

export function PhoneHandover({ p, teamId, name, onClose }) {
  const [checks, setChecks] = useState(p.install?.handover?.checks || {});
  const [lifts, setLifts] = useState(p.install?.handover?.lifts || []);
  const [code, setCode] = useState('');
  const [client, setClient] = useState(p.install?.handover?.clientName || p.contactPerson || p.clientName || '');
  const [sign, setSign] = useState(p.install?.handover?.signature || null);
  const [signing, setSigning] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const allTicked = HANDOVER_CHECKS.every((c) => checks[c]);
  const addLift = (c, tag) => { const k = String(c || '').trim().toUpperCase(); if (k && !lifts.some((x) => x.code === k)) setLifts([...lifts, { code: k, tag: tag || null }]); };
  const fromScan = async (text) => {
    setScanning(false);
    const tag = /#\/lift\/([a-z0-9]{6,20})/i.exec(text || '')?.[1];
    if (!tag) return act(async () => { throw new Error(t('This is not a Dee Cee lift sticker')); });
    const info = await getOneSafe(tag);
    addLift(info?.code || tag, tag);
  };
  const save = () => act(async () => {
    if (!allTicked) throw new Error(t('Tick every check first'));
    if (!client.trim()) throw new Error(t('Write the name of the person taking the handover'));
    if (!sign) throw new Error(t('Take the client’s signature'));
    setBusy(true);
    const loc = await here();
    await updateDoc('projects', p.id, { install: { ...(p.install || {}), handover: { checks, lifts, clientName: client.trim(), signature: sign, at: Date.now(), date: today(), by: name || '', ...(loc ? { loc } : {}) } } }, p.code);
    await postActivity({ projectId: p.id, clientId: p.clientId, text: `Handed over on site to ${client.trim()} by ${name || 'the site team'} — waiting for the office to confirm.`, visibleToClient: false, teamId: p.teamId || teamId || null, kind: 'site' });
    onClose();
  }, t('Handover saved — the office will confirm it')).finally(() => setBusy(false));
  return (
    <Modal title={t('Hand over to the client')} wide onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>{t('Cancel')}</button><button className="btn" disabled={busy} onClick={save}>{busy ? t('Saving…') : t('Save handover')}</button></>}>
      <h4 className="section-title">{t('Checks')}</h4>
      <ul className="tick-list">{HANDOVER_CHECKS.map((c) => <li key={c}><label><input type="checkbox" checked={!!checks[c]} onChange={(e) => setChecks({ ...checks, [c]: e.target.checked })} /> {t(c)}</label></li>)}</ul>
      <h4 className="section-title">{t('Photos')}</h4>
      <div className="row between"><span className="muted small">{t('Cabin inside, car operating panel and the landing doors — they go to the client too')}</span><PhotoUploader refId={p.id} clientId={p.clientId} projectId={p.id} teamId={p.teamId || teamId} label={t('Add photo')} /></div>
      <PhotoGrid refId={p.id} />
      <h4 className="section-title">{t('Lift stickers')}</h4>
      <div className="row gap wrap">
        {'BarcodeDetector' in window && <button type="button" className="btn ghost sm" onClick={() => setScanning(true)}><Icon k="camera" /> {t('Scan sticker')}</button>}
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder={t('or type the code, e.g. DCL-0012')} style={{ maxWidth: 220 }} />
        <button type="button" className="btn ghost sm" onClick={() => { addLift(code); setCode(''); }}>{t('Add')}</button>
      </div>
      {lifts.length > 0 && <p className="small">{lifts.map((x) => <Badge key={x.code} tone="green">{x.code}</Badge>)}</p>}
      {scanning && <QrScan onResult={fromScan} onClose={() => setScanning(false)} />}
      <h4 className="section-title">{t('Client')}</h4>
      <Field label={t('Name of the person taking the handover')}><input value={client} onChange={(e) => setClient(e.target.value)} /></Field>
      {sign && !signing ? <div className="row gap"><img src={sign} alt="" className="sig-img" /><button className="btn ghost sm" onClick={() => setSigning(true)}>{t('Sign again')}</button></div>
        : signing ? <SignaturePad onSave={(s) => { setSign(s); setSigning(false); }} onCancel={() => setSigning(false)} />
          : <button className="btn ghost wide" onClick={() => setSigning(true)}>{t('Client signs here')}</button>}
    </Modal>
  );
}

async function getOneSafe(tag) { try { return await getOne('liftTags', tag); } catch { return null; } }

// camera QR reader (phones with Chrome); the sticker holds the lift's link
function QrScan({ onResult, onClose }) {
  const vid = React.useRef(null);
  React.useEffect(() => {
    let stream, stop = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        vid.current.srcObject = stream; await vid.current.play();
        const det = new window.BarcodeDetector({ formats: ['qr_code'] });
        while (!stop) {
          const codes = await det.detect(vid.current).catch(() => []);
          if (codes.length) { stop = true; onResult(codes[0].rawValue); break; }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch { onClose(); act(async () => { throw new Error(t('Camera not available — type the code instead')); }); }
    })();
    return () => { stop = true; stream?.getTracks().forEach((x) => x.stop()); };
  }, []);
  return <div className="qr-scan"><video ref={vid} playsInline muted /><button className="btn ghost sm" onClick={onClose}>{t('Cancel')}</button></div>;
}

// office: handover done on the phone, waiting to be confirmed
export function PhoneHandoverNote({ p, canConfirm, onConfirm }) {
  const h = p.install?.handover;
  if (!h) return null;
  return (
    <div className="card"><div className="card-body">
      <div className="row between wrap"><b>{p.handoverAt ? 'Handed over on site' : 'Handed over on site — please confirm'}</b>{!p.handoverAt && canConfirm && <button className="btn sm" onClick={onConfirm}>Confirm handover</button>}</div>
      <div className="muted small">{fmtDateTime(h.at)} · by {h.by} · received by <b>{h.clientName}</b>{h.lifts?.length ? ' · lifts ' + h.lifts.map((x) => x.code).join(', ') : ''}</div>
      <div className="row gap wrap" style={{ marginTop: 6 }}>{h.signature && <img src={h.signature} alt="Client signature" className="sig-img" />}<span className="small">{Object.keys(h.checks || {}).filter((k) => h.checks[k]).length}/{HANDOVER_CHECKS.length} checks done</span></div>
    </div></div>
  );
}

/* The installation plan as a checklist: stages 1–4, client & civil work, stages 5–6, stage 7 handover */
export function PlanChecklist({ p, compact }) {
  const sw = siteWorkDone(p);
  const row = (ok, text, key, sub) => <li key={key} className={ok ? 'ok' : ''}>{ok ? '✓' : '○'} {text}{sub ? <span className="muted small"> {sub}</span> : null}</li>;
  return (
    <div className="plan-list">
      <div className="plan-head small muted">{t('Our work')} · {t('after dispatch 1')}{sent(p, 1) ? '' : ` (${t('not sent yet')})`}</div>
      <ul className="checklist">{STAGES.filter((s) => s.phase === 1).map((s) => row(stageDone(p, s.k), `${t('Stage')} ${s.n} — ${t(s.label)}`, s.k))}</ul>
      <div className="plan-head small muted">{t("Client's work & civil work")} · {sw.count}/{sw.total}</div>
      {compact ? (sw.all ? <ul className="checklist">{row(true, t('All done'), 'sw')}</ul> : <p className="small">{t('Pending')}: {sw.pending.map((x) => t(x)).join(', ')}</p>)
        : <ul className="checklist">{SITE_WORK.map((x) => row(sw.done.includes(x), t(x), x, CIVIL_WORK.includes(x) ? '(' + t('civil') + ')' : ''))}</ul>}
      <div className="plan-head small muted">{t('Our work')} · {t('after dispatch 2')}{sent(p, 2) ? '' : ` (${t('not sent yet')})`}</div>
      <ul className="checklist">
        {STAGES.filter((s) => s.phase === 2).map((s) => row(stageDone(p, s.k), `${t('Stage')} ${s.n} — ${t(s.label)}`, s.k))}
        {row(!!p.handoverAt, `${t('Stage')} 7 — ${t('Handover')}`, 's7')}
      </ul>
    </div>
  );
}
