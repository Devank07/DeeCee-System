import React, { useState } from 'react';
import { cleanScope } from '../proposal';
import { addDoc, updateDoc, deleteDoc, me } from '../data';
import { useCol, Modal, Field, act, Badge, Note } from '../ui';
import { inr, calcTotals } from '../utils';
import { hasAny } from '../roles';

/* ================= LIFT PRESETS =================
   A preset is a ready lift set-up — make, type, drive, capacity, machine, doors, sizes, cabin finish, features,
   terms — and optionally its price lines. Pick one at the top of "Lift & shaft" and the quotation fills in;
   only the site details (floors, shaft size, travel) are left to enter. */

// these belong to one site / one client, so a preset never carries or overwrites them
const SITE_KEYS = ['floors', 'stops', 'openingsN', 'travel', 'shaftW', 'shaftD', 'architect', 'architectTitle', 'siteSupervisor', 'siteVisit',
  'buildingType', 'officeName', 'officeAddress', 'cityCode', 'stopsAuto', 'openingsAuto', 'travelAuto', 'stateAuto'];
export const presetOf = (x) => { const o = Object.fromEntries(Object.entries(x || {}).filter(([k]) => !SITE_KEYS.includes(k) && !k.startsWith('_'))); if (o.clientScope) o.clientScope = cleanScope(o.clientScope); return o; };
const KIND = { PASSENGER: 'Passenger', HOME: 'Home', 'HOSPITAL / STRETCHER': 'Stretcher', GOODS: 'Goods', CAR: 'Car', DUMBWAITER: 'Dumbwaiter', CAPSULE: 'Capsule' };
export const presetLine = (x = {}) => [KIND[x.liftKind] || x.liftKind, x.drive, x.persons ? `${x.persons} persons` : '', x.speed ? `${x.speed} m/s` : '',
  (x.door || '').replace(/^Automatic /, '').split('—')[0].trim(), x.color].filter(Boolean).join(' · ');
const priceOf = (s) => (s.items?.length ? calcTotals(s.items, s.gstRate ?? 18, 0).total : 0);
export const canEditPresets = (user) => hasAny(user, 'sales');

/* The row of presets at the top of "Lift & shaft" */
export function PresetBar({ onApply, onSave, locked }) {
  const presets = useCol('liftPresets');
  const [open, setOpen] = useState(false);
  const list = [...presets].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  if (locked) return null;
  return (
    <div className="preset-bar">
      <div className="row between wrap">
        <b className="small">Start from a preset</b>
        <div className="row gap">
          {onSave && <button type="button" className="btn ghost sm" onClick={onSave}>Save this as a preset</button>}
          {list.length > 6 && <button type="button" className="btn ghost sm" onClick={() => setOpen(!open)}>{open ? 'Fewer' : `All ${list.length}`}</button>}
        </div>
      </div>
      {list.length === 0 ? <p className="muted small">No presets yet. Fill in a lift you quote often, then press <i>Save this as a preset</i>.</p> : (
        <div className="preset-chips">
          {(open ? list : list.slice(0, 6)).map((s) => (
            <button type="button" key={s.id} className="preset-chip" onClick={() => onApply(s)} title={s.note || presetLine(s.x)}>
              <b>{s.name}</b><span>{presetLine(s.x)}</span>{priceOf(s) > 0 && <span className="pc-price">{inr(priceOf(s))} incl. GST</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* Save the lift on screen as a preset — new, or replacing one with the same name */
export function SavePreset({ x, items, gstRate, onClose }) {
  const presets = useCol('liftPresets');
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [withPrice, setWithPrice] = useState(() => calcTotals(items || [], gstRate, 0).total > 0);
  const same = presets.find((s) => (s.name || '').trim().toLowerCase() === name.trim().toLowerCase());
  const save = () => act(async () => {
    if (!name.trim()) throw new Error('Give the preset a name, e.g. "Home lift 4 person glass door"');
    const data = { name: name.trim(), note: note.trim(), x: presetOf(x), items: withPrice ? (items || []).map((i) => ({ ...i })) : null, gstRate: withPrice ? Number(gstRate) || 0 : null, by: me()?.name || '', at: Date.now() };
    if (same) await updateDoc('liftPresets', same.id, data, data.name);
    else await addDoc('liftPresets', data, data.name);
    onClose();
  }, same ? 'Preset updated' : 'Preset saved');
  return (
    <Modal title="Save as a lift preset" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>{same ? 'Replace preset' : 'Save preset'}</button></>}>
      <p className="muted small">Saves the lift set-up on screen: {presetLine(presetOf(x))}. Floors, shaft size, travel and site details are not saved — they are different for every site.</p>
      <Field label="Preset name *"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Home lift 4 person, glass door" list="preset-names" autoFocus />
        <datalist id="preset-names">{presets.map((s) => <option key={s.id} value={s.name} />)}</datalist></Field>
      {same && <Note tone="amber">A preset called “{same.name}” already exists — saving replaces it.</Note>}
      <Field label="Note (optional)"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="When to use it, e.g. for G+3 houses" /></Field>
      <label className="check"><input type="checkbox" checked={withPrice} onChange={(e) => setWithPrice(e.target.checked)} /> Also save the price lines ({items?.length || 0} lines, {inr(calcTotals(items || [], gstRate, 0).total)} incl. GST)</label>
    </Modal>
  );
}

/* Enquiries → Lift presets: see, rename and delete presets */
export function PresetManager({ user, onClose }) {
  const presets = useCol('liftPresets');
  const can = canEditPresets(user);
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const list = [...presets].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  return (
    <Modal title="Lift presets" wide onClose={onClose} footer={<button className="btn" onClick={onClose}>Done</button>}>
      <p className="muted small">To make a preset: open a quotation (or start a new one), set up the lift, then on <b>Lift &amp; shaft</b> press <i>Save this as a preset</i>. To change one, apply it, make the changes and save it again with the same name.</p>
      {list.length === 0 && <p className="muted">No presets yet.</p>}
      <div className="preset-list">
        {list.map((s) => (
          <div key={s.id} className="preset-row">
            {edit?.id === s.id ? (
              <div className="form-grid" style={{ flex: 1 }}>
                <Field label="Name"><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
                <Field label="Note"><input value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></Field>
                <div className="row gap"><button className="btn sm" onClick={() => act(async () => { if (!edit.name.trim()) throw new Error('Name is needed'); await updateDoc('liftPresets', s.id, { name: edit.name.trim(), note: edit.note.trim() }, edit.name); setEdit(null); }, 'Saved')}>Save</button><button className="btn ghost sm" onClick={() => setEdit(null)}>Cancel</button></div>
              </div>
            ) : (<>
              <div style={{ flex: 1 }}>
                <b>{s.name}</b> {priceOf(s) > 0 ? <Badge tone="green">{inr(priceOf(s))} incl. GST</Badge> : <Badge tone="grey">No prices</Badge>}
                <div className="small">{presetLine(s.x)}</div>
                <div className="muted small">{[s.x?.machine, s.x?.carW && s.x?.carD ? `Car ${s.x.carW} × ${s.x.carD} × ${s.x.carH} mm` : '', s.x?.panels, s.x?.lopcop].filter(Boolean).join(' · ')}</div>
                {s.note && <div className="muted small">{s.note}</div>}
                <div className="muted small">Saved by {s.by || '—'}</div>
              </div>
              {can && <div className="row gap">
                <button className="btn ghost sm" onClick={() => setEdit({ id: s.id, name: s.name || '', note: s.note || '' })}>Rename</button>
                {del === s.id
                  ? <button className="btn sm danger" onClick={() => act(() => deleteDoc('liftPresets', s.id, s.name), 'Preset deleted — quotations made with it are not changed')}>Yes, delete</button>
                  : <button className="btn ghost sm danger" onClick={() => setDel(s.id)}>Delete</button>}
              </div>}
            </>)}
          </div>
        ))}
      </div>
    </Modal>
  );
}
