import React, { useState } from 'react';
import { updateDoc, postActivity, me } from '../data';
import { useCol, PageHeader, Card, Badge, Modal, Field, Select, act, go, DataTable, Tabs, Stat, Note, FileList, FileUpload } from '../ui';
import { fmtDate, fmtDateTime, today, addDays, num, shortRef, refSortKey, addrLine } from '../utils';
import { hasAny, isAdminU } from '../roles';
import { useOfficeView, inOfficeView } from '../office';
import { typeLine, floorsLine } from '../proposal';

/* ================= DRAWINGS =================
   The drawing team's own page: every confirmed order's GA drawing — who is doing it, by when, which revision,
   whether the client approved it or asked for changes, and everything they need to draw it. */

export const DSTATUS = ['Pending', 'In progress', 'Issued', 'Changes asked', 'Approved'];
const TONE = { Pending: 'grey', 'In progress': 'blue', Issued: 'amber', 'Changes asked': 'red', Approved: 'green' };
const st = (p) => p.drawing?.status || 'Pending';
const log = (text) => ({ at: Date.now(), by: me()?.name || '', text });
// the order changed after the last drawing was issued → it may need a new revision
// only size / layout changes matter to the drawing — not prices, phone numbers or terms
const DRAW_KEYS = ['shaftW', 'shaftD', 'pit', 'overhead', 'overheadNote', 'carW', 'carD', 'carH', 'entW', 'entH', 'floors', 'stops', 'openings', 'openingsN', 'door', 'liftKind', 'drive', 'persons', 'capacityKg', 'lifts', 'origin', 'machineRoom', 'travel', 'buildingType', 'siteAddress'];
const drawChanges = (p) => (p.orderChanges || []).filter((c) => c.at > (p.drawing?.at || 0)).flatMap((c) => (c.changes || []).filter((d) => DRAW_KEYS.includes(d.k)));
const changedSince = (p) => !!p.drawing?.at && ['Issued', 'Approved'].includes(st(p)) && drawChanges(p).length > 0;

export default function Drawings({ user, params }) {
  const all = useCol('projects', [['status', 'in', ['Order', 'On Hold']]]);
  const ov = useOfficeView();
  const rows0 = ov.multi && ov.view !== 'all' ? all.filter(inOfficeView) : all;
  const reqs = useCol('clientRequests', [['type', '==', 'drawing'], ['status', '==', 'New']]);
  const staff = useCol('staff').filter((s) => s.active !== false);
  const [tab, setTab] = useState(['waiting', 'approved', 'all'].includes(params[0]) ? params[0] : 'todo');
  const open = all.find((p) => p.id === params[1]) || all.find((p) => p.id === params[0]);
  const [onlyMine, setOnlyMine] = useState(false);
  const asked = (p) => reqs.some((r) => r.projectId === p.id && r.decision !== 'Approved');
  const todo = (p) => p.advance?.confirmed && (['Pending', 'In progress', 'Changes asked'].includes(st(p)) || asked(p) || changedSince(p));
  const lists = {
    todo: rows0.filter(todo),
    waiting: rows0.filter((p) => st(p) === 'Issued' && !asked(p) && !changedSince(p)),
    approved: rows0.filter((p) => st(p) === 'Approved' && !changedSince(p)),
    all: rows0,
  };
  const rows = lists[tab].filter((p) => !onlyMine || p.drawing?.assignedTo === user.staffId);
  const late = lists.todo.filter((p) => p.drawing?.due && p.drawing.due < today());
  const notYet = rows0.filter((p) => !p.advance?.confirmed && st(p) === 'Pending').length;
  return (
    <div className="page">
      <PageHeader title="Drawings" sub="GA drawings for every confirmed order — who is drawing it, by when, which revision and what the client said" />
      <div className="stats">
        <Stat label="To draw / revise" value={lists.todo.length} tone={late.length ? 'red' : lists.todo.length ? 'amber' : 'green'} sub={late.length ? `${late.length} past the due date` : 'Advance received'} onClick={() => setTab('todo')} />
        <Stat label="With the client" value={lists.waiting.length} sub="Issued, waiting for approval" onClick={() => setTab('waiting')} />
        <Stat label="Approved" value={lists.approved.length} tone="green" onClick={() => setTab('approved')} />
        <Stat label="Waiting for advance" value={notYet} sub="Drawing starts after the advance" />
      </div>
      <div className="row between wrap">
        <Tabs value={tab} onChange={setTab} tabs={[{ key: 'todo', label: `To do (${lists.todo.length})` }, { key: 'waiting', label: `With client (${lists.waiting.length})` }, { key: 'approved', label: 'Approved' }, { key: 'all', label: 'All orders' }]} />
        {user.staffId && <label className="check"><input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Only mine</label>}
      </div>
      <Card pad={false}>
        <DataTable csvName="drawings" rows={rows} searchable onRow={(p) => go('drawings/' + tab + '/' + p.id)}
          empty={{ icon: 'orders', title: tab === 'todo' ? 'Nothing to draw' : 'Nothing here', children: tab === 'todo' ? 'Orders show here once the advance is received.' : '' }}
          columns={[
            { key: 'clientNo', label: 'Client no.', render: (p) => <span className="qno">{shortRef(p.quote?.refNo || p.quoteNo) || '—'}</span>, sortValue: (p) => refSortKey(p.quote?.refNo || p.quoteNo), csv: (p) => shortRef(p.quote?.refNo || p.quoteNo) },
            { key: 'clientName', label: 'Client', render: (p) => <><b>{p.clientName}</b><div className="muted small">{addrLine(p.siteAddress, p.siteCity)}</div></>, csv: (p) => p.clientName },
            { key: 'lift', label: 'Lift', value: (p) => liftLine(p) },
            { key: 'status', label: 'Drawing', render: (p) => <><Badge tone={TONE[st(p)]}>{st(p)}{p.drawing?.rev != null && st(p) !== 'Pending' ? ' · Rev ' + p.drawing.rev : ''}</Badge>
              {asked(p) && <div className="danger-text small">Client asked for changes</div>}{changedSince(p) && <div className="danger-text small">Order changed after Rev {p.drawing.rev}</div>}</>, csv: (p) => st(p) },
            { key: 'who', label: 'Drawing by', value: (p) => p.drawing?.assignedName || '—' },
            { key: 'due', label: 'Due', sortValue: (p) => p.drawing?.due || '9', render: (p) => (p.drawing?.due ? <span className={p.drawing.due < today() && todo(p) ? 'danger-text' : ''}>{fmtDate(p.drawing.due)}</span> : <span className="muted">—</span>), csv: (p) => p.drawing?.due || '' },
            { key: 'advance', label: 'Advance', value: (p) => (p.advance?.confirmed ? fmtDate(p.advance.at) : 'Not yet'), sortValue: (p) => p.advance?.at || 0 },
          ]} />
      </Card>
      {open && <DrawingPanel p={open} user={user} staff={staff} reqs={reqs.filter((r) => r.projectId === open.id)} onClose={() => go('drawings/' + tab)} />}
    </div>
  );
}

const liftLine = (p) => {
  const x = p.proposal || {}; const s = p.liftSpec || {};
  return [`${p.lifts || 1} × ${(x.liftKind ? x.liftKind[0] + x.liftKind.slice(1).toLowerCase() + ' lift' : s.type || 'Lift')}`, x.floors || s.stops, x.persons ? x.persons + ' persons' : s.capacity, x.drive].filter(Boolean).join(' · ');
};

/* One order's drawing: the sizes to draw from, files, status and history */
function DrawingPanel({ p, user, staff, reqs, onClose }) {
  const x = p.proposal || {};
  const can = isAdminU(user) || hasAny(user, 'drawing');
  const files = useCol('files', [['projectId', '==', p.id], ['kind', '==', 'Drawing']]);
  const nextRev = files.length ? Math.max(...files.map((d) => num(d.rev))) + 1 : 0;
  const [upload, setUpload] = useState(false);
  const [changes, setChanges] = useState(false);
  const d = p.drawing || {};
  const set = (patch, text, msg, visible) => act(async () => {
    await updateDoc('projects', p.id, { drawing: { ...d, ...patch, log: [...(d.log || []), log(text)] } }, p.code);
    if (visible !== undefined) await postActivity({ projectId: p.id, clientId: p.clientId, text, visibleToClient: visible, kind: 'drawing' });
  }, msg);
  const people = staff.filter((s) => (s.department || '').toLowerCase().includes('draw') || s.id === d.assignedTo);
  const pick = people.length ? people : staff;
  const survey = p.survey || null;
  const spec = [
    ['Lift', x.origin ? typeLine(x) : liftLine(p)], ['Lifts', p.lifts || x.lifts || 1], ['Floors', x.floors ? floorsLine(x) : p.liftSpec?.stops],
    ['Shaft (W × D)', x.shaftW ? `${x.shaftW} × ${x.shaftD || '?'} mm` : 'Not measured yet'], ['Pit / overhead', [x.pit ? 'Pit ' + x.pit + ' mm' : '', x.overhead ? 'Overhead ' + x.overhead + ' mm' + (x.overheadNote ? ' (' + x.overheadNote + ')' : '') : ''].filter(Boolean).join(' · ')],
    ['Car (W × D × H)', x.carW || x.carD ? `${x.carW || '?'} × ${x.carD || '?'} × ${x.carH || '?'} mm` : `To fit the shaft${x.carH ? ' · height ' + x.carH + ' mm' : ''}`], ['Door', [x.door, x.entW ? `${x.entW} × ${x.entH || '?'} mm clear` : ''].filter(Boolean).join(' · ')],
    ['Capacity / speed', [x.persons ? `${x.persons} persons / ${x.capacityKg} kg` : p.liftSpec?.capacity, x.speed ? x.speed + ' m/s' : ''].filter(Boolean).join(' · ')],
    ['Building', x.buildingType], ['Architect', x.architect],
  ].filter(([, v]) => v);
  return (
    <Modal title={<>{p.clientName} <Badge tone={TONE[st(p)]}>{st(p)}{d.rev != null && st(p) !== 'Pending' ? ' · Rev ' + d.rev : ''}</Badge></>} wide onClose={onClose} footer={<>
      <button className="btn ghost" onClick={() => go('orders/' + p.id)}>Open client tab</button>
      <span className="spacer" />
      {can && st(p) === 'Pending' && <button className="btn ghost" onClick={() => set({ status: 'In progress', startedAt: Date.now() }, 'Drawing started')}>Start drawing</button>}
      {can && ['Issued'].includes(st(p)) && <button className="btn ghost" onClick={() => setChanges(true)}>Client asked changes</button>}
      {can && st(p) === 'Issued' && <button className="btn ghost" onClick={() => set({ status: 'Approved', approvedAt: Date.now() }, `Drawing Rev ${d.rev ?? 0} approved by client.`, 'Marked approved', true)}>Approved by client</button>}
      {can && <button className="btn" disabled={!p.advance?.confirmed && !isAdminU(user)} title={!p.advance?.confirmed ? 'Unlocks after the advance is received' : ''} onClick={() => setUpload(true)}>Upload Rev {nextRev}</button>}
    </>}>
      {!p.advance?.confirmed && <Note tone="amber">The advance is not received yet — the drawing can be issued after it.</Note>}
      {reqs.filter((r) => r.decision !== 'Approved').map((r) => <Note key={r.id} tone="red"><b>Client asked for changes</b> on {r.fileTitle || 'the drawing'}{r.rev != null ? ' (Rev ' + r.rev + ')' : ''}: {r.text || r.note || r.comment || '—'} <span className="muted small">· {fmtDateTime(r.at || r.createdAt)}</span></Note>)}
      {changedSince(p) && <Note tone="red"><b>The order changed after Rev {d.rev} was issued.</b> {drawChanges(p).slice(0, 6).map((c) => `${c.label}: ${c.from} → ${c.to}`).join('; ')}</Note>}
      {d.changeNote && st(p) === 'Changes asked' && <Note tone="amber"><b>Changes to make:</b> {d.changeNote}</Note>}
      <div className="dr-grid">
        <div>
          <h4 className="section-title">What to draw</h4>
          <dl className="dl">{spec.map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>
          {survey && <><h4 className="section-title">Site survey {survey.at ? '· ' + fmtDate(survey.at) : ''}</h4>
            <dl className="dl">{[['Shaft', survey.shaftW ? `${survey.shaftW} × ${survey.shaftD} mm` : ''], ['Pit', survey.pit], ['Overhead', survey.overhead], ['Floors', survey.floors], ['Notes', survey.notes]].filter(([, v]) => v).map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl></>}
        </div>
        <div>
          <h4 className="section-title">Who and when</h4>
          <div className="form-grid">
            <Field label="Drawing by"><Select options={pick.map((s) => ({ value: s.id, label: s.name }))} placeholder="— Not given —" value={d.assignedTo || ''} disabled={!can}
              onChange={(e) => { const s = staff.find((y) => y.id === e.target.value); set({ assignedTo: s?.id || null, assignedName: s?.name || '' }, s ? 'Given to ' + s.name : 'Not given to anyone', 'Saved'); }} /></Field>
            <Field label="Due"><input type="date" value={d.due || ''} disabled={!can} onChange={(e) => set({ due: e.target.value }, 'Due date ' + (e.target.value ? fmtDate(e.target.value) : 'removed'), 'Saved')} /></Field>
          </div>
          {!d.due && can && <div className="chips">{[3, 5, 7].map((n) => <button key={n} className="chip" onClick={() => set({ due: addDays(today(), n) }, 'Due date ' + fmtDate(addDays(today(), n)), 'Saved')}>In {n} days</button>)}</div>}
          {d.log?.length > 0 && <ul className="tk-hist">{[...d.log].reverse().slice(0, 8).map((h, i) => <li key={i}><span className="muted small">{fmtDateTime(h.at)} · {h.by}</span><div>{h.text}</div></li>)}</ul>}
        </div>
      </div>
      <h4 className="section-title">Drawing files</h4>
      <FileList projectId={p.id} kind="Drawing" canDelete={can} canToggle={can || hasAny(user, 'sales')} phone={p.contactPhone} clientName={p.contactPerson || p.clientName} />
      {upload && <FileUpload project={p} kind="Drawing" nextRev={nextRev} onClose={() => setUpload(false)} onDone={async ({ rev, visibleToClient, shareWithTeam }) => {
        await updateDoc('projects', p.id, { drawing: { ...d, status: 'Issued', rev, at: Date.now(), by: me()?.name || '', changeNote: '', log: [...(d.log || []), log(`Rev ${rev} issued${visibleToClient ? ' and shared with the client' : ''}`)] } }, p.code);
        await postActivity({ projectId: p.id, clientId: p.clientId, text: `Drawing Rev ${rev} issued${visibleToClient ? ' — please review and approve' : ''}.`, visibleToClient, teamId: shareWithTeam ? p.teamId || null : null, kind: 'drawing' });
        for (const r of reqs.filter((y) => y.decision !== 'Approved')) await updateDoc('clientRequests', r.id, { status: 'Done', doneAt: Date.now(), doneBy: me()?.name || '', reply: `Rev ${rev} made with your changes` }).catch(() => {});
      }} />}
      {changes && <AskedChanges onClose={() => setChanges(false)} onSave={(note) => set({ status: 'Changes asked', changeNote: note }, 'Client asked for changes: ' + note, 'Saved — it is back in To do', false).then(() => setChanges(false))} />}
    </Modal>
  );
}

function AskedChanges({ onClose, onSave }) {
  const [note, setNote] = useState('');
  return (
    <Modal title="Client asked for changes" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={() => (note.trim() ? onSave(note.trim()) : act(async () => { throw new Error('Write what the client wants changed'); }))}>Save</button></>}>
      <Field label="What should change? *"><textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. machine room door on the left, pit 1600" autoFocus /></Field>
    </Modal>
  );
}
