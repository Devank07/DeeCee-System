// Admin: delete a login and/or a staff member from the system.
// Removes the person's access profile (users/{uid}) — they can no longer use the software.
// The Firebase sign-in account itself can only be removed in the Firebase console (free plan has no server code).
import React, { useState } from 'react';
import { Modal, act, Note, useCol } from '../ui';
import { deleteDoc, updateDoc, queryOnce, me, logAudit, DEMO } from '../data';
import { rolesOf, roleLabel } from '../roles';
import { loginLabel } from '../utils';

export async function deletePerson({ login, staff, alsoStaff, clientsTouched = true }) {
  if (login) {
    await deleteDoc('users', login.id, `Login ${login.email} (${login.name || ''})`);
    if (login.clientId && clientsTouched) {
      await updateDoc('clients', login.clientId, { portal: null }, 'Portal login removed').catch(() => {});
    }
  }
  if (staff && alsoStaff) {
    // take them out of their team (and as leader), then remove the record and salary
    const teams = await queryOnce('teams', []).catch(() => []);
    for (const t of teams.filter((x) => x.leaderId === staff.id)) await updateDoc('teams', t.id, { leaderId: '' }, t.name).catch(() => {});
    const reports = await queryOnce('staff', [['reportsTo', '==', staff.id]]).catch(() => []);
    for (const r of reports) await updateDoc('staff', r.id, { reportsTo: staff.reportsTo || null }, r.name).catch(() => {});
    await deleteDoc('payroll', staff.id, staff.name).catch(() => {});
    await deleteDoc('staff', staff.id, `Staff ${staff.name}`);
  }
  logAudit('Deleted', 'people', `${staff?.name || login?.name || login?.email}${login ? ' · login removed' : ''}${staff && alsoStaff ? ' · staff record removed' : ''}`);
}

/* Confirmation dialog. Pass a login, a staff record, or both. */
export function DeletePersonModal({ login, staff, onClose, onDone }) {
  const self = login && login.id === me()?.id;
  const ownStaff = staff && me()?.staffId === staff.id;
  const [alsoStaff, setAlsoStaff] = useState(!!staff && !login ? true : !!staff);
  const [typed, setTyped] = useState('');
  const name = staff?.name || login?.name || login?.email || 'this person';
  const isClient = login && rolesOf(login).includes('client');
  const blocked = self || ownStaff;
  const run = async () => {
    await act(() => deletePerson({ login, staff, alsoStaff }), `${name} removed from the system`);
    onDone?.(); onClose();
  };
  return (
    <Modal title={`Delete ${name}?`} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Keep</button><button className="btn danger-btn" disabled={blocked || typed.trim().toUpperCase() !== 'DELETE'} onClick={run}>Delete</button></>}>
      {blocked ? <Note tone="red">You can't delete your own login or your own staff record.</Note> : (<>
        <ul className="del-list">
          {login && <li><b>Login</b> {loginLabel(login.email)} — {roleLabel(login)}. {isClient ? 'The client can no longer open the portal.' : 'They can no longer sign in to the software.'}</li>}
          {staff && (
            <li>
              <label className="check"><input type="checkbox" checked={alsoStaff} disabled={!login} onChange={(e) => setAlsoStaff(e.target.checked)} /> <b>Staff record</b> — {staff.designation || staff.department || ''}{staff.teamId ? ', removed from their site team' : ''}, salary record deleted</label>
              {!alsoStaff && <p className="muted small">Keep the staff record (e.g. they still work here but no longer need a login). To mark someone who has left, untick “Currently working” instead.</p>}
            </li>
          )}
        </ul>
        <p className="muted small">Kept for your records: their past attendance, tasks, jobs, diary entries, quotations and the audit log (shown with their name). People who reported to them now report to their manager.</p>
        <Note tone="amber">This cannot be undone. {login && !DEMO && <>Their sign-in email{isClient ? ' / mobile number' : ''} stays reserved in Firebase — to reuse it for someone else, also delete it in the <b>Firebase console → Authentication → Users</b>.</>}</Note>
        <input className="mt" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type DELETE to confirm" />
      </>)}
    </Modal>
  );
}

/* For a staff record, find its login (Admin can read all users) */
export function useLoginOf(staffId) {
  const users = useCol('users', [['staffId', '==', staffId || '_none_']], !!staffId);
  return users[0] || null;
}
