import React, { useEffect, useState } from 'react';
import { setDoc, getOne, backend, me } from '../data';
import { useCol, Card, Badge, act, logoUrl, useSettings } from '../ui';
import { Icon } from '../icons';
import { waLink, fmtDate, uid as makeId } from '../utils';

/* ================= CLIENT RATINGS =================
   After a handover or a service fix the office sends the client a link (no login needed): 1–5 stars and a comment.
   4–5 stars → the client is invited to post a Google review (Settings → Company → Google review link). */

const token = () => (makeId() + makeId()).replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 14);
const baseUrl = (company) => (company.portalUrl || location.origin).replace(/\/+$/, '').replace(/\/#.*$/, '');

export async function makeRating({ kind, projectId = null, visitId = null, complaintId = null, clientId = null, clientName = '', what = '', teamName = '' }, company) {
  const t = token();
  await setDoc('ratings', t, {
    token: t, kind, projectId, visitId, complaintId, clientId, clientName, what, teamName,
    company: company.letterName || company.name || 'Dee Cee Elevators', phone: company.phone || '', googleUrl: company.googleReviewUrl || '',
    sentAt: Date.now(), sentBy: me()?.name || '', stars: null, ratedAt: null,
  }, clientName);
  return `${baseUrl(company)}/#/rate/${t}`;
}

// "Ask for a rating" — makes the link and opens WhatsApp to the client
export function AskRating({ kind, phone, name, ctx, label = 'Ask for a rating' }) {
  const company = useSettings();
  const [busy, setBusy] = useState(false);
  const ask = () => act(async () => {
    if (!phone) throw new Error('No phone number for this client');
    setBusy(true);
    const w = window.open('', '_blank'); // opened now so the phone does not block it
    const url = await makeRating({ kind, ...ctx }, company);
    const text = kind === 'handover'
      ? `Dear ${name || 'Sir / Madam'}, thank you for choosing ${company.letterName || company.name || 'Dee Cee Elevators'}. Your lift has been handed over — could you take 10 seconds to rate our work? ${url}`
      : `Dear ${name || 'Sir / Madam'}, our team has attended to your lift. How was the service? Please rate it here (10 seconds): ${url}`;
    const link = waLink(phone, text);
    if (w) w.location.href = link; else location.href = link;
  }, 'Rating link made').finally(() => setBusy(false));
  return <button className="btn ghost sm" disabled={busy} onClick={ask}><Icon k="star" size={14} /> {label}</button>;
}

/* Public page: #/rate/<token> — no login */
export function RatePublic({ tag }) {
  const [r, setR] = useState(undefined);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { getOne('ratings', tag).then((x) => setR(x || null)).catch(() => setR(null)); }, [tag]);
  if (r === undefined) return <div className="center-screen"><div className="spinner" /></div>;
  const send = async () => {
    if (!stars) return setErr('Please tap the stars');
    setBusy(true); setErr('');
    try { await backend().update('ratings', tag, { stars, comment: comment.trim().slice(0, 600), ratedAt: Date.now() }); setDone(true); }
    catch { setErr('Could not send — please try again.'); }
    setBusy(false);
  };
  const already = r?.ratedAt && !done;
  const good = (done ? stars : r?.stars) >= 4;
  return (
    <div className="lift-pub">
      <div className="lp-card">
        <div className="lp-head"><img src={logoUrl} alt="" /><div><b>{r?.company || 'Dee Cee Elevators'}</b><div className="muted small">Your feedback</div></div></div>
        {!r ? <p>This link is not valid any more.</p> : (done || already) ? (
          <div className="lp-done">
            <Icon k="check" size={32} />
            <h2>Thank you{r.clientName ? ', ' + r.clientName.replace(/^(Mr|Mrs|Ms|Dr|M\/s)\.?\s*/i, '').split(' ')[0] : ''}!</h2>
            <p>{already ? 'You have already rated this — thank you.' : good ? 'We are glad you are happy with our work.' : 'We are sorry it was not better. Our team will call you to put it right.'}</p>
            {good && r.googleUrl && <><p className="small">Would you share a few words on Google? It helps other families choose a safe lift.</p><a className="btn" href={r.googleUrl} target="_blank" rel="noreferrer">Write a Google review</a></>}
          </div>
        ) : (<>
          <h2 className="rate-q">{r.kind === 'handover' ? 'How was our lift installation?' : 'How was our service visit?'}</h2>
          {r.what && <p className="muted small">{r.what}</p>}
          <div className="stars" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={n + ' star' + (n > 1 ? 's' : '')} className={n <= stars ? 'on' : ''} onClick={() => setStars(n)}>★</button>)}
          </div>
          <div className="muted small rate-word">{['', 'Very bad', 'Not good', 'OK', 'Good', 'Excellent'][stars]}</div>
          <textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={stars && stars < 4 ? 'What went wrong? We will put it right.' : 'Anything you want to tell us (optional)'} />
          {err && <p className="danger-text small">{err}</p>}
          <button className="btn wide" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send'}</button>
        </>)}
      </div>
    </div>
  );
}

/* Office: ratings received */
export function RatingsCard() {
  const all = useCol('ratings', [['ratedAt', '>', 0]]);
  const sent = useCol('ratings', [['ratedAt', '==', null]]);
  const list = [...all].sort((a, b) => b.ratedAt - a.ratedAt);
  const last90 = list.filter((x) => Date.now() - x.ratedAt < 90 * 86400000);
  const avg = last90.length ? (last90.reduce((s, x) => s + x.stars, 0) / last90.length).toFixed(1) : '—';
  return (
    <Card title={<>Client ratings <Badge tone={avg >= 4 ? 'green' : avg === '—' ? 'grey' : 'amber'}>{avg === '—' ? 'none yet' : `${avg} ★ · last 90 days`}</Badge></>}>
      <p className="muted small">{list.length} rated · {sent.length} link{sent.length === 1 ? '' : 's'} sent and not answered yet. Ask for ratings from a client tab after handover, or from a finished complaint.</p>
      <div className="rate-list">
        {list.slice(0, 15).map((x) => (
          <div key={x.id} className={'rate-row' + (x.stars <= 3 ? ' low' : '')}>
            <span className="rate-stars">{'★'.repeat(x.stars)}<span className="muted">{'★'.repeat(5 - x.stars)}</span></span>
            <div><b>{x.clientName}</b> <span className="muted small">· {x.kind === 'handover' ? 'Installation' : 'Service'}{x.teamName ? ' · ' + x.teamName : ''} · {fmtDate(x.ratedAt)}</span>
              {x.comment && <div className="small">“{x.comment}”</div>}</div>
          </div>
        ))}
      </div>
    </Card>
  );
}
