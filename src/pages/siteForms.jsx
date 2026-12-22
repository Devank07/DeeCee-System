import { t } from '../i18n';
import React, { useState } from 'react';
import { Modal, Field, act, Note } from '../ui';
import { updateDoc, postActivity, me } from '../data';
import { MaterialRequestFields, requestMaterial } from './material';
import { today, addDays } from '../utils';
import { SITE_CHECKLIST } from '../constants';
import { STAGES, CLIENT_WORK, CIVIL_WORK, SITE_WORK, stageDone, siteWorkDone, stageName } from '../installPlan';

/* Site readiness report — installation manager or the site team's technicians */
export function SiteForm({ p, onClose }) {
  const [checks, setChecks] = useState(p.site?.checks || {});
  const missing = SITE_CHECKLIST.filter((c) => !checks[c]);
  const [ready, setReady] = useState(p.site?.status === 'Ready' || missing.length === 0);
  const [notes, setNotes] = useState('');
  const canRequest = !p.material?.requested && !['Dispatched', 'Delivered'].includes(p.material?.status);
  const [mat, setMat] = useState({ on: true, neededBy: addDays(today(), 7), note: '' });
  const save = async () => {
    const status = ready ? 'Ready' : 'Not ready';
    await act(async () => {
      await updateDoc('projects', p.id, { site: { status, checks, notes: notes || p.site?.notes || '', at: Date.now(), by: me()?.name || '' } }, p.code);
      if (ready && canRequest && mat.on) await requestMaterial({ ...p, site: { status } }, mat);
      const text = ready
        ? `Site checked: ready for installation.${notes ? ' ' + notes : ''}`
        : `Site not ready yet — pending: ${missing.join(', ') || 'see notes'}.${notes ? ' ' + notes : ''}`;
      await postActivity({ projectId: p.id, clientId: p.clientId, text, visibleToClient: true, teamId: p.teamId || null, kind: 'site' });
    }, ready ? t(canRequest && mat.on ? 'Site ready — material requested from the Material team' : 'Site marked ready') : t('Site status sent'));
    onClose();
  };
  return (
    <Modal title={t('Site readiness')} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>{t("Cancel")}</button><button className="btn" onClick={save}>{t("Send site status")}</button></>}>
      <p className="muted small">{p.clientName} · {p.siteAddress}</p>
      <ul className="tick-list">
        {SITE_CHECKLIST.map((c) => (
          <li key={c}><label><input type="checkbox" checked={!!checks[c]} onChange={(e) => { const n = { ...checks, [c]: e.target.checked }; setChecks(n); setReady(SITE_CHECKLIST.every((x) => n[x])); }} /> {t(c)}</label></li>
        ))}
      </ul>
      <div className="seg-choice">
        <button className={ready ? 'on ok' : ''} onClick={() => setReady(true)}>{t("✓ Site is ready")}</button>
        <button className={!ready ? 'on bad' : ''} onClick={() => setReady(false)}>{t("✕ Not ready")}</button>
      </div>
      {ready && canRequest && <MaterialRequestFields value={mat} onChange={setMat} />}
      {ready && missing.length > 0 && <Note>{t("Some checks are not ticked. Make sure the site really is ready before the material is sent.")}</Note>}
      <Field label={t('Notes for office & client')}><textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={ready ? t('Anything to note') : t('What is pending at site and who needs to do it')} /></Field>
      <p className="muted small">{t("The client sees this update on their portal. Add photos from the Site photos section.")}</p>
    </Modal>
  );
}

/* Installation progress — installation manager or the site team.
   Our stages 1–4, then the client's and civil work (checked by our team), then stages 5–6. Stage 7 is the handover. */
export function InstallForm({ p, onClose }) {
  const [st, setSt] = useState(() => Object.fromEntries(STAGES.map((s) => [s.k, stageDone(p, s.k)])));
  const [work, setWork] = useState(() => Object.fromEntries(SITE_WORK.map((x) => [x, siteWorkDone(p).done.includes(x)])));
  const [notes, setNotes] = useState('');
  const doneN = STAGES.filter((s) => st[s.k]).length;
  const progress = Math.round((doneN / STAGES.length) * 100);
  const save = async () => {
    const before = Object.fromEntries(STAGES.map((s) => [s.k, stageDone(p, s.k)]));
    const beforeW = siteWorkDone(p).done;
    const newly = STAGES.filter((s) => st[s.k] && !before[s.k]).map(stageName);
    const newlyW = SITE_WORK.filter((x) => work[x] && !beforeW.includes(x));
    const status = progress >= 100 ? 'Completed' : progress > 0 || newlyW.length ? 'In progress' : 'Not started';
    const who = me()?.name || '';
    const keep = (prev, on) => (on ? prev || { at: Date.now(), by: who } : null);
    const old = p.install || {};
    const stages = Object.fromEntries(STAGES.map((s) => [s.k, keep(old.stages?.[s.k], st[s.k])]));
    const siteWork = Object.fromEntries(SITE_WORK.map((x) => [x, keep(old.siteWork?.[x], work[x])]));
    await act(async () => {
      await updateDoc('projects', p.id, { install: { ...old, status, stages, siteWork, progress, notes, at: Date.now(), by: who } }, p.code);
      const parts = [...newly.map((x) => x + ' done'), ...(newlyW.length ? [`client / civil work checked: ${newlyW.join(', ')}`] : [])];
      const text = status === 'Completed'
        ? 'Installation complete (stages 1–6) — ready for handover.'
        : `Installation ${progress}%${parts.length ? ' — ' + parts.join('; ') : ''}.${notes ? ' ' + notes : ''}`;
      await postActivity({ projectId: p.id, clientId: p.clientId, text, visibleToClient: true, teamId: p.teamId || null, kind: 'install' });
    }, t('Installation status sent'));
    onClose();
  };
  const stageRow = (s) => <li key={s.k}><label><input type="checkbox" checked={!!st[s.k]} onChange={(e) => setSt({ ...st, [s.k]: e.target.checked })} /> <b>{t('Stage')} {s.n}</b> — {t(s.label)}</label></li>;
  const workRow = (x) => <li key={x}><label><input type="checkbox" checked={!!work[x]} onChange={(e) => setWork({ ...work, [x]: e.target.checked })} /> {t(x)}</label></li>;
  const swCount = SITE_WORK.filter((x) => work[x]).length;
  return (
    <Modal title={t("Update installation status")} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>{t("Cancel")}</button><button className="btn" onClick={save}>{t('Send status')} ({progress}%)</button></>}>
      <p className="muted small">{p.clientName} · {p.title}</p>
      <h4 className="section-title">{t('Our work — after dispatch 1')}</h4>
      <ul className="tick-list">{STAGES.filter((s) => s.phase === 1).map(stageRow)}</ul>
      <h4 className="section-title">{t("Client's work")} <span className="muted small">({swCount}/{SITE_WORK.length} {t('checked')})</span></h4>
      <p className="muted small">{t('Tick only after you have seen it done at site. Add a photo in Site photos.')}</p>
      <ul className="tick-list">{CLIENT_WORK.map(workRow)}</ul>
      <h4 className="section-title">{t('Civil work')}</h4>
      <ul className="tick-list">{CIVIL_WORK.map(workRow)}</ul>
      <h4 className="section-title">{t('Our work — after dispatch 2')}</h4>
      <ul className="tick-list">{STAGES.filter((s) => s.phase === 2).map(stageRow)}</ul>
      <div className="progress big"><div style={{ width: progress + '%' }} /></div>
      <Field label={t('Notes (shared with office & client)')}><textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('Work done today, problems, material short…')} /></Field>
    </Modal>
  );
}
