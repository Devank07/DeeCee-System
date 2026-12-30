// Enquiries and lift problems sent from the company website (collection webRequests, see firestore.rules).
import React, { useState } from 'react';
import { useCol, Card, Badge, act } from '../ui';
import { updateDoc, me } from '../data';
import { fmtDateTime, waLink } from '../utils';
import { stateOfCity } from '../constants';
import ProposalForm from './ProposalForm';
import { ComplaintForm } from './Service';

const atOf = (r) => (r.at?.toMillis ? r.at.toMillis() : r.at?.seconds ? r.at.seconds * 1000 : r.at || 0);
const close = (r, how) => act(() => updateDoc('webRequests', r.id, { status: 'Done', doneHow: how, doneAt: Date.now(), doneBy: me()?.name || '' }, r.name), how === 'Not relevant' ? 'Removed from the list' : 'Done');

function Row({ r, actions }) {
  return (
    <li className="web-req">
      <div className="grow">
        <div className="small muted">{fmtDateTime(atOf(r))}{r.page ? ' · ' + r.page : ''}</div>
        <b>{r.company ? `${r.company} — ${r.name}` : r.name}</b>{r.city && <span className="muted"> · {r.city}</span>}
        <div className="small">{[r.liftType, r.floors && 'Floors: ' + r.floors, r.liftCode && 'Lift code: ' + r.liftCode].filter(Boolean).join(' · ')}</div>
        {r.message && <p className="small pre web-msg">{r.message}</p>}
        <div className="small"><a href={'tel:' + r.phone}>{r.phone}</a>{r.email && <> · <a href={'mailto:' + r.email}>{r.email}</a></>} · <a href={waLink(r.phone, `Dear ${r.name}, thank you for contacting Dee Cee Elevators. `)} target="_blank" rel="noreferrer">WhatsApp</a></div>
      </div>
      <div className="row gap wrap web-act">{actions}</div>
    </li>
  );
}

// Enquiries page: turn a website enquiry into a client enquiry & quotation
export function WebEnquiries() {
  const rows = useCol('webRequests', [['status', '==', 'New']]).filter((r) => r.kind === 'enquiry').sort((a, b) => atOf(b) - atOf(a));
  const [open, setOpen] = useState(null);
  if (!rows.length) return null;
  return (
    <Card title={<>From the website <Badge tone="amber">{rows.length} new</Badge></>} className="web-card">
      <ul className="web-list">{rows.map((r) => <Row key={r.id} r={r} actions={<>
        <button className="btn sm" onClick={() => setOpen(r)}>Make enquiry</button>
        <button className="btn ghost sm" onClick={() => close(r, 'Not relevant')}>Not relevant</button>
      </>} />)}</ul>
      {open && <ProposalForm prefill={{ name: open.name, phone: open.phone, email: open.email || '', clientCompany: open.company || '', siteCity: open.city || '', siteState: stateOfCity(open.city) || '', source: 'Website', notes: [open.liftType, open.floors && 'Floors ' + open.floors, open.message].filter(Boolean).join(' · ').slice(0, 500) }}
        onSaved={(pid) => updateDoc('webRequests', open.id, { status: 'Done', doneHow: 'Enquiry made', projectId: pid, doneAt: Date.now(), doneBy: me()?.name || '' }, open.name).catch(() => {})}
        onClose={() => setOpen(null)} />}
    </Card>
  );
}

// Service page: a lift problem sent from the website becomes a complaint
export function WebProblems() {
  const rows = useCol('webRequests', [['status', '==', 'New']]).filter((r) => r.kind === 'problem').sort((a, b) => atOf(b) - atOf(a));
  const [open, setOpen] = useState(null);
  if (!rows.length) return null;
  return (
    <Card title={<>Lift problems from the website <Badge tone="red">{rows.length}</Badge></>} className="web-card">
      <p className="muted small">Not linked to a lift yet — pick the client when making the complaint. QR-sticker reports appear under Lifts.</p>
      <ul className="web-list">{rows.map((r) => <Row key={r.id} r={r} actions={<>
        <button className="btn sm" onClick={() => setOpen(r)}>Make complaint</button>
        <button className="btn ghost sm" onClick={() => close(r, 'Not relevant')}>Not relevant</button>
      </>} />)}</ul>
      {open && <ComplaintForm initial={{ issue: [open.message, open.liftCode && '(Lift code ' + open.liftCode + ')', open.company && '— ' + open.company].filter(Boolean).join(' ').slice(0, 500), contactPhone: open.phone, reportedVia: 'Website' }}
        onSaved={() => updateDoc('webRequests', open.id, { status: 'Done', doneHow: 'Complaint made', doneAt: Date.now(), doneBy: me()?.name || '' }, open.name).catch(() => {})}
        onClose={() => setOpen(null)} />}
    </Card>
  );
}
