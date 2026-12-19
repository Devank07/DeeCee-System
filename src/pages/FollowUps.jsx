import React, { useState } from 'react';
import { updateDoc, me } from '../data';
import { Card, Badge, act, go, Field } from '../ui';
import { today, addDays, fmtDate, waLink, shortRef, titled } from '../utils';
import { waText } from '../prefs';
import { isAdminU } from '../roles';
import { quoteTotal } from '../workflow';

/* ================= FOLLOW-UPS =================
   Every quotation gets followed up by itself: today's follow-ups are listed with the message ready.
   One tap sends it on WhatsApp and books the next follow-up (3, then 5, 7, 10, 15 days later).
   After 6 follow-ups without an answer the system suggests marking it lost. */

const GAPS = [3, 5, 7, 10, 15, 15];
export const nextGap = (n) => GAPS[Math.min(n, GAPS.length - 1)];
const MAX = 6;

// the message changes with each follow-up, so the client does not get the same text every time
function defaultText(n, v) {
  const hi = `Dear ${v.client}`;
  if (n === 0) return `${hi}, this is ${v.me} from ${v.company}. Hope you received our proposal ${v.ref} for ${v.lift}. Please let me know if you have any questions — happy to explain anything.`;
  if (n === 1) return `${hi}, just following up on our proposal ${v.ref}. If it helps, we can arrange a site visit or a call with our engineer. — ${v.me}, ${v.company}`;
  if (n === 2) return `${hi}, checking in about your lift (${v.ref}). Have you had a chance to discuss it? We can work around your timeline. — ${v.me}, ${v.company}`;
  return `${hi}, ${v.me} from ${v.company} here. Is the lift project (${v.ref}) still planned? Let me know whenever you are ready and we will take it forward.`;
}

export function followText(p, user, company) {
  const n = (p.enquiry?.followUps || []).length;
  const v = { client: titled(p.clientTitle, p.contactPerson || p.clientName), ref: shortRef(p.quote?.refNo || p.quoteNo) ? (p.quote?.refNo || p.quoteNo) : 'for your lift', lift: p.title || 'your lift', me: (user?.name || '').split(' ')[0], company: company?.letterName || company?.name || 'Dee Cee Elevators' };
  return waText('followup', v, defaultText(n, v));
}

async function logFollow(p, how, note = '', days) {
  const list = p.enquiry?.followUps || [];
  const gap = days ?? nextGap(list.length + 1);
  await updateDoc('projects', p.id, {
    enquiry: {
      ...(p.enquiry || {}),
      followUps: [...list, { at: Date.now(), by: me()?.name || '', how, note }],
      lastFollowUp: today(),
      followUpDate: addDays(today(), gap),
      ...(p.enquiry?.status === 'New' || !p.enquiry?.status ? { status: 'Contacted' } : {}),
    },
  }, p.quoteNo);
}

export function FollowUpsToday({ user, enquiries, company, staff }) {
  const t = today();
  const admin = isAdminU(user);
  const [all, setAll] = useState(admin);
  const due = enquiries.filter((p) => p.status === 'Enquiry' && p.enquiry?.followUpDate && p.enquiry.followUpDate <= t && quoteTotal(p) > 0)
    .filter((p) => all || !p.salesBy || p.salesBy === user.staffId)
    .sort((a, b) => a.enquiry.followUpDate.localeCompare(b.enquiry.followUpDate));
  const mineCount = enquiries.filter((p) => p.status === 'Enquiry' && p.enquiry?.followUpDate <= t && p.salesBy === user.staffId).length;
  if (!due.length && !admin && !mineCount) return null;
  return (
    <Card title={<>Today’s follow-ups <Badge tone={due.length ? 'amber' : 'green'}>{due.length}</Badge></>}
      actions={admin && <label className="check small"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Everyone’s</label>}>
      {due.length === 0 ? <p className="muted small">No follow-ups due today. New quotations come up here 2 days after they are made.</p> : (
        <div className="fu-list">{due.map((p) => <FollowRow key={p.id} p={p} user={user} company={company} staff={staff} />)}</div>
      )}
    </Card>
  );
}

function FollowRow({ p, user, company, staff }) {
  const [note, setNote] = useState(null);
  const n = (p.enquiry?.followUps || []).length;
  const msg = followText(p, user, company);
  const late = p.enquiry.followUpDate < today();
  const who = p.salesName || staff?.find((s) => s.id === p.salesBy)?.name;
  const last = (p.enquiry?.followUps || []).slice(-1)[0];
  return (
    <div className={'fu-row' + (late ? ' late' : '')}>
      <div className="fu-main">
        <button className="link" onClick={() => go('enquiries/' + p.id)}><b>{p.clientName}</b></button> <span className="qno">{shortRef(p.quote?.refNo || p.quoteNo)}</span>
        <div className="muted small">{p.title}{who ? ' · ' + who : ''} · {late ? <span className="danger-text">due {fmtDate(p.enquiry.followUpDate)}</span> : 'due today'} · {n ? `${n} follow-up${n > 1 ? 's' : ''} done` : 'first follow-up'}</div>
        {last && <div className="muted small">Last: {fmtDate(last.at)} — {last.how}{last.note ? ': ' + last.note : ''}</div>}
        {p.enquiry?.notes && <div className="muted small">Note: {p.enquiry.notes}</div>}
        {n >= MAX && <div className="small danger-text">{n} follow-ups with no answer — mark it lost if the client has gone quiet.</div>}
      </div>
      <div className="fu-acts">
        {p.contactPhone && <a className="btn sm wa-btn" href={waLink(p.contactPhone, msg)} target="_blank" rel="noreferrer" onClick={() => act(() => logFollow(p, 'WhatsApp'), `Sent — next follow-up in ${nextGap(n + 1)} days`)}>Send on WhatsApp</a>}
        {p.contactPhone && <a className="btn ghost sm" href={'tel:' + p.contactPhone} onClick={() => setNote('')}>Call</a>}
        <select className="sm" value="" aria-label="Move the follow-up" onChange={(e) => e.target.value && act(() => logFollow(p, 'Moved', '', Number(e.target.value)), 'Follow-up moved')}>
          <option value="">Later…</option>{[1, 2, 3, 7, 15, 30].map((d) => <option key={d} value={d}>In {d} day{d > 1 ? 's' : ''}</option>)}
        </select>
      </div>
      {note !== null && (
        <div className="fu-note">
          <Field label="What did the client say?"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Will decide after Diwali" autoFocus /></Field>
          <div className="row gap"><button className="btn sm" onClick={() => act(() => logFollow(p, 'Call', note.trim()), 'Call saved').then(() => setNote(null))}>Save call</button><button className="btn ghost sm" onClick={() => setNote(null)}>Cancel</button></div>
        </div>
      )}
    </div>
  );
}

// on the client tab: the follow-up history
export function FollowHistory({ p }) {
  const list = p.enquiry?.followUps || [];
  if (!list.length) return null;
  return (
    <div className="fu-hist">
      <span className="muted small">Follow-ups ({list.length})</span>
      {[...list].reverse().slice(0, 8).map((x, i) => <div key={i} className="small">{fmtDate(x.at)} · {x.how} · {x.by}{x.note ? ' — ' + x.note : ''}</div>)}
    </div>
  );
}
