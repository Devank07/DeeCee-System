/* New / edit AMC.
   1. Client — type a name, company or phone: pick an existing client (their details fill in) or add a new one right here.
   2. The lift — ours (Dee Cee) or another brand's. For another brand we note the make, the lift and its condition when we
      took it over, and can add the lifts to the lift register so they get a code and a QR sticker like ours.
   3. The contract — type, period, value, visits, billing. */
import React, { useMemo, useState } from 'react';
import { useCol, Modal, Field, Select, useForm, act, go } from '../ui';
import { addDoc, updateDoc, setDoc, nextNumber, nextSerial, postActivity } from '../data';
import { AMC_TYPES, STATE_NAMES, stateFromGstin, stateOfCity } from '../constants';
import { fmtDate, today, addDays, addMonths, addrLine, cleanPhone, TITLES } from '../utils';
import { clientFields, clientPersonOf } from '../clientName';
import { useSettings } from '../ui';
import { AMC_BILLING } from './Reminders';
import { liftToken, publicTag } from './Lifts';

export const LIFT_BRANDS = ['Otis', 'KONE', 'Schindler', 'TK Elevator (thyssenkrupp)', 'Johnson Lifts', 'Mitsubishi Electric', 'Hitachi', 'Fujitec', 'Toshiba', 'Hyundai', 'Kinetic Hyundai', 'Omega Elevators', 'Escon Elevators', 'Epic Elevators', 'Local / unbranded'];
export const TAKEOVER = ['Working well', 'Working, needs repairs', 'Not working'];
export const isOtherBrand = (a) => a?.ours === false;
export const makeOf = (a) => (a?.ours === false ? a.brand || 'Other brand' : 'Dee Cee');

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const DETAILS = ['contactPerson', 'phone', 'email', 'address', 'city', 'state', 'gstin'];

export function AmcForm({ initial = {}, onClose }) {
  const company = useSettings();
  const clients = useCol('clients');
  const start = initial.start || today();
  const { f, setF, bind, set } = useForm({
    type: 'Comprehensive', lifts: 1, visitsPerYear: 12, value: '', start, end: addDays(addMonths(start, 12), -1), status: 'Active',
    brand: '', liftInfo: {}, takeover: '', takeoverNote: '', prevMaintainer: '', addToRegister: true, ...initial,
    ours: initial.ours !== false, // older AMCs have no make saved: they are ours
  });
  const picked = clients.find((c) => c.id === f.clientId) || null;
  // the client's details as shown in the form; start from the client record, then the AMC's own copy
  const [cd, setCd] = useState(null);
  const details = cd || (picked ? {
    contactPerson: f.contactPerson || picked.contactPerson || clientPersonOf(picked) || '', phone: f.contactPhone || picked.phone || '', email: f.contactEmail || picked.email || '',
    address: picked.address || '', city: f.siteCity || picked.city || '', state: f.siteState || picked.state || '', gstin: picked.gstin || '',
  } : { contactPerson: '', phone: '', email: '', address: '', city: '', state: '', gstin: '' });
  const setD = (k, v) => setCd((s) => {
    const next = { ...(s || details), [k]: v };
    if (k === 'city') { const st = stateOfCity(v); if (st && !next.state) next.state = st; }
    return next;
  });
  const [q, setQ] = useState('');
  const [isNew, setIsNew] = useState(false);
  const [nc, setNc] = useState({ company: '', person: '', personTitle: '' });
  const [sameSite, setSameSite] = useState(!initial.siteAddress || (picked && initial.siteAddress === picked.address));
  const [updateClient, setUpdateClient] = useState(false);
  const cLifts = useCol('lifts', [['clientId', '==', f.clientId || '_']], !!f.clientId);

  const matches = useMemo(() => {
    const k = norm(q), digits = cleanPhone(q);
    if (k.length < 2) return [];
    return clients.filter((c) => norm(c.name).includes(k) || norm(c.company).includes(k) || norm(c.person).includes(k) || norm(c.contactPerson).includes(k) || (digits.length >= 4 && cleanPhone(c.phone).includes(digits)))
      .slice(0, 8);
  }, [q, clients]);

  const choose = (c) => { setF((p) => ({ ...p, clientId: c.id, liftIds: [], liftCodes: [] })); setCd(null); setIsNew(false); setQ(''); setSameSite(true); };
  const startNew = () => {
    const looksLikePhone = cleanPhone(q).length >= 6;
    setIsNew(true); setF((p) => ({ ...p, clientId: '' })); setCd({ contactPerson: '', phone: looksLikePhone ? q.trim() : '', email: '', address: '', city: '', state: '', gstin: '' });
    setNc({ company: '', person: looksLikePhone ? '' : q.trim(), personTitle: '' }); setQ('');
  };
  const clear = () => { setF((p) => ({ ...p, clientId: '', liftIds: [], liftCodes: [] })); setIsNew(false); setCd(null); };

  const toggleLift = (l) => setF((p) => {
    const ids = new Set(p.liftIds || []);
    ids.has(l.id) ? ids.delete(l.id) : ids.add(l.id);
    const pick = cLifts.filter((x) => ids.has(x.id));
    return { ...p, liftIds: [...ids], liftCodes: pick.map((x) => x.code), lifts: pick.length || p.lifts };
  });
  const li = f.liftInfo || {};
  const setLi = (k, v) => setF((p) => ({ ...p, liftInfo: { ...(p.liftInfo || {}), [k]: v } }));

  const save = () => act(async () => {
    const d = details;
    if (!f.clientId && !isNew) throw new Error('Choose the client, or add a new one');
    if (isNew && !nc.company.trim() && !nc.person.trim()) throw new Error("Enter the client's name or company");
    if (!d.phone.trim()) throw new Error('Enter the phone number');
    if (!f.ours && !String(f.brand || '').trim()) throw new Error('Choose the make of the lift');
    if (!f.start || !f.end) throw new Error('Enter the contract period');
    if (f.end < f.start) throw new Error('The end date is before the start');

    // 1. the client: new → create; existing → fill what the record is missing (and update it when asked)
    let clientId = f.clientId, clientName = picked?.name || '';
    const rec = { contactPerson: d.contactPerson.trim(), phone: d.phone.trim(), email: d.email.trim(), address: d.address.trim(), city: d.city.trim(), state: d.state || stateFromGstin(d.gstin), gstin: (d.gstin || '').toUpperCase().trim() };
    if (isNew) {
      const cf = clientFields(nc.company, nc.person, nc.personTitle);
      clientName = cf.name;
      clientId = await addDoc('clients', { ...cf, ...rec, source: 'AMC' }, cf.name);
    } else if (picked) {
      const patch = {};
      for (const k of DETAILS) if (rec[k] && (!picked[k] || (updateClient && picked[k] !== rec[k]))) patch[k] = rec[k];
      if (Object.keys(patch).length) await updateDoc('clients', picked.id, patch, picked.name);
    }

    // 2. the AMC
    const { id, createdAt, createdBy, createdByName, updatedAt, updatedBy, addToRegister, ...data } = f;
    Object.assign(data, {
      clientId, clientName, contactPerson: rec.contactPerson, contactPhone: rec.phone, contactEmail: rec.email,
      siteAddress: (sameSite ? addrLine(rec.address, rec.city) : f.siteAddress) || addrLine(rec.address, rec.city), siteCity: rec.city, siteState: rec.state,
      ours: !!f.ours, brand: f.ours ? '' : String(f.brand).trim(),
    });
    if (f.ours) { delete data.takeover; delete data.takeoverNote; delete data.prevMaintainer; data.liftInfo = {}; }

    // 3. another brand's lifts join the lift register (code + QR sticker), once
    if (!id && !f.ours && addToRegister && !(data.liftIds || []).length) {
      const n = Math.max(1, Math.min(20, Number(data.lifts) || 1));
      const ids = [], codes = [];
      for (let i = 0; i < n; i++) {
        const code = 'DCL-' + String(await nextSerial('LIFTNO', 1)).padStart(4, '0');
        const tag = liftToken();
        const lift = {
          clientId, clientName, name: n > 1 ? `Lift ${i + 1}` : '', make: data.brand, ours: false,
          address: data.siteAddress, city: rec.city, type: li.type || '', capacity: li.capacity || '', stops: li.stops || '', drive: li.drive || '',
          installDate: li.year ? `${li.year}-01-01` : '', notes: [li.controller && 'Controller: ' + li.controller, li.year && 'Installed about ' + li.year, data.takeover && 'At takeover: ' + data.takeover + (data.takeoverNote ? ' — ' + data.takeoverNote : '')].filter(Boolean).join('\n'),
          code, tag, active: true,
        };
        const lid = await addDoc('lifts', lift, code);
        await setDoc('liftTags', tag, publicTag({ ...lift, id: lid }, company), false);
        ids.push(lid); codes.push(code);
      }
      data.liftIds = ids; data.liftCodes = codes;
    }

    if (id) { await updateDoc('amcs', id, data, data.number); return { id }; }
    data.number = await nextNumber('AMC');
    const nid = await addDoc('amcs', data, data.number);
    if (data.renewedFrom) await updateDoc('amcs', data.renewedFrom, { status: 'Renewed' });
    await postActivity({ clientId, projectId: data.projectId || null, text: `AMC ${data.number} (${data.type}${data.ours ? '' : ', ' + data.brand + ' lift'}) active from ${fmtDate(data.start)} to ${fmtDate(data.end)}.`, visibleToClient: true, kind: 'service' });
    return { id: nid, isNew: true };
  }, f.id ? 'AMC updated' : 'AMC created').then((r) => { onClose(); if (r?.isNew) go('service/amc/' + r.id); }).catch(() => {});

  const showDetails = !!picked || isNew;
  return (
    <Modal title={f.id ? 'Edit AMC ' + (f.number || '') : 'New AMC'} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>{f.id ? 'Save' : 'Create AMC'}</button></>}>
      {/* ---- 1. client ---- */}
      <h4 className="section-title">Client</h4>
      {!showDetails ? (
        <div className="amc-find">
          <div className="field span2">
            <span className="field-label">Client name, company or phone *</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Start typing — existing clients show below" autoFocus aria-autocomplete="list" aria-controls="amc-client-list" />
          </div>
          {q.trim().length >= 2 && (
            <ul className="amc-pick" id="amc-client-list" role="listbox">
              {matches.map((c) => (
                <li key={c.id}><button type="button" role="option" aria-selected="false" onClick={() => choose(c)}>
                  <b>{c.name}</b>
                  <span className="muted small">{[c.company && clientPersonOf(c), c.phone, c.city].filter(Boolean).join(' · ') || 'No details yet'}</span>
                </button></li>
              ))}
              <li><button type="button" className="amc-new" onClick={startNew}>+ Add “{q.trim()}” as a new client</button></li>
            </ul>
          )}
        </div>
      ) : (
        <>
          {picked && (
            <div className="amc-chosen">
              <div><b>{picked.name}</b>{picked.company && clientPersonOf(picked) ? <span className="muted"> · {clientPersonOf(picked)}</span> : null}</div>
              {!f.id && <button type="button" className="btn ghost sm" onClick={clear}>Change</button>}
            </div>
          )}
          <div className="form-grid">
            {isNew && <>
              <Field label="Company name (if any)" span={2} hint="When filled, the client is shown by the company name everywhere"><input value={nc.company} onChange={(e) => setNc((s) => ({ ...s, company: e.target.value }))} placeholder="Leave blank for a person" /></Field>
              <Field label={nc.company.trim() ? "Person's name" : 'Client name *'} span={2}>
                <div className="title-row"><select className="title-sel" value={nc.personTitle} onChange={(e) => setNc((s) => ({ ...s, personTitle: e.target.value }))} aria-label="Title"><option value="">None</option>{TITLES.filter((t) => !/^m\/s/i.test(t)).map((t) => <option key={t}>{t}</option>)}</select><input value={nc.person} onChange={(e) => setNc((s) => ({ ...s, person: e.target.value }))} /></div>
              </Field>
            </>}
            <Field label="Contact person" hint="Who the service team should call"><input value={details.contactPerson} onChange={(e) => setD('contactPerson', e.target.value)} /></Field>
            <Field label="Phone *"><input value={details.phone} onChange={(e) => setD('phone', e.target.value)} inputMode="tel" /></Field>
            <Field label="Email"><input type="email" value={details.email} onChange={(e) => setD('email', e.target.value)} /></Field>
            <Field label="GSTIN"><input value={details.gstin} onChange={(e) => setD('gstin', e.target.value)} placeholder="For the AMC invoice (optional)" /></Field>
            <Field label="Address" span={2}><textarea rows={2} value={details.address} onChange={(e) => setD('address', e.target.value)} /></Field>
            <Field label="City"><input value={details.city} onChange={(e) => setD('city', e.target.value)} /></Field>
            <Field label="State"><Select options={STATE_NAMES} value={details.state} onChange={(e) => setD('state', e.target.value)} /></Field>
            <label className="check span2"><input type="checkbox" checked={sameSite} onChange={(e) => setSameSite(e.target.checked)} /> The lift is at this address</label>
            {!sameSite && <Field label="Site address (where the lift is)" span={2}><input {...bind('siteAddress')} /></Field>}
            {picked && DETAILS.some((k) => picked[k] && details[k] && picked[k] !== details[k]) && (
              <label className="check span2"><input type="checkbox" checked={updateClient} onChange={(e) => setUpdateClient(e.target.checked)} /> Also change these details on the client's record (otherwise only this AMC uses them)</label>
            )}
          </div>
        </>
      )}

      {/* ---- 2. the lift ---- */}
      <h4 className="section-title">The lift</h4>
      <div className="amc-make" role="radiogroup" aria-label="Whose lift">
        <button type="button" role="radio" aria-checked={!!f.ours} className={'amc-make-opt' + (f.ours ? ' on' : '')} onClick={() => set('ours', true)}><b>Our lift</b><span>Installed by Dee Cee</span></button>
        <button type="button" role="radio" aria-checked={!f.ours} className={'amc-make-opt' + (!f.ours ? ' on' : '')} onClick={() => setF((p) => ({ ...p, ours: false, liftIds: [], liftCodes: [] }))}><b>Other brand</b><span>We are taking over its maintenance</span></button>
      </div>
      <div className="form-grid">
        {!f.ours && <>
          <Field label="Make *"><input list="amc-brands" {...bind('brand')} placeholder="Otis, KONE, Schindler…" /><datalist id="amc-brands">{LIFT_BRANDS.map((b) => <option key={b} value={b} />)}</datalist></Field>
          <Field label="Maintained till now by"><input {...bind('prevMaintainer')} placeholder="The company or person before us (optional)" /></Field>
          <Field label="Type of lift"><input value={li.type || ''} onChange={(e) => setLi('type', e.target.value)} placeholder="Passenger, home, goods, hospital…" /></Field>
          <Field label="Floors / stops"><input value={li.stops || ''} onChange={(e) => setLi('stops', e.target.value)} placeholder="e.g. G+4" /></Field>
          <Field label="Capacity"><input value={li.capacity || ''} onChange={(e) => setLi('capacity', e.target.value)} placeholder="Persons / kg" /></Field>
          <Field label="Drive / machine"><input value={li.drive || ''} onChange={(e) => setLi('drive', e.target.value)} placeholder="MRL gearless, geared, hydraulic…" /></Field>
          <Field label="Controller make"><input value={li.controller || ''} onChange={(e) => setLi('controller', e.target.value)} placeholder="e.g. Monarch, Step, the brand's own" /></Field>
          <Field label="Installed around (year)"><input inputMode="numeric" maxLength={4} value={li.year || ''} onChange={(e) => setLi('year', e.target.value.replace(/\D/g, ''))} placeholder="e.g. 2015" /></Field>
          <Field label="Condition when we took it over"><Select options={TAKEOVER} {...bind('takeover')} /></Field>
          <Field label="What needs attention"><input {...bind('takeoverNote')} placeholder="Repairs or parts found at the first inspection" /></Field>
        </>}
        {f.ours && cLifts.filter((l) => l.ours !== false).length > 0 && (
          <Field label="Lifts covered" span={2} hint="From the lift register — each lift's history then shows this AMC">
            <div className="chips">{cLifts.filter((l) => l.ours !== false).map((l) => <label key={l.id} className={'chip' + ((f.liftIds || []).includes(l.id) ? ' on' : '')}><input type="checkbox" hidden checked={(f.liftIds || []).includes(l.id)} onChange={() => toggleLift(l)} />{l.code}{l.name ? ' · ' + l.name : ''}</label>)}</div>
          </Field>
        )}
        {!f.ours && cLifts.filter((l) => l.ours === false).length > 0 && (
          <Field label="Lifts covered" span={2} hint="This client's other-brand lifts already in the lift register">
            <div className="chips">{cLifts.filter((l) => l.ours === false).map((l) => <label key={l.id} className={'chip' + ((f.liftIds || []).includes(l.id) ? ' on' : '')}><input type="checkbox" hidden checked={(f.liftIds || []).includes(l.id)} onChange={() => toggleLift(l)} />{l.code}{l.name ? ' · ' + l.name : ''}{l.make ? ' · ' + l.make : ''}</label>)}</div>
          </Field>
        )}
        <Field label="No. of lifts"><input type="number" min="1" {...bind('lifts', 'number')} /></Field>
        {!f.ours && !f.id && !(f.liftIds || []).length && (
          <label className="check"><input type="checkbox" checked={!!f.addToRegister} onChange={(e) => set('addToRegister', e.target.checked)} /> Add to the lift register with a QR sticker</label>
        )}
      </div>

      {/* ---- 3. contract ---- */}
      <h4 className="section-title">Contract</h4>
      <div className="form-grid">
        <Field label="Type"><Select options={AMC_TYPES} placeholder={false} {...bind('type')} /></Field>
        <Field label="Billing" hint="Invoices for each period show up under “AMC bills due”"><Select options={Object.keys(AMC_BILLING)} placeholder={false} value={f.billing || 'Yearly'} onChange={(e) => set('billing', e.target.value)} /></Field>
        <Field label="Start"><input type="date" value={f.start} onChange={(e) => setF((p) => ({ ...p, start: e.target.value, end: e.target.value ? addDays(addMonths(e.target.value, 12), -1) : p.end }))} /></Field>
        <Field label="End"><input type="date" {...bind('end')} /></Field>
        <Field label="Contract value / year (₹, incl. GST)"><input type="number" {...bind('value', 'number')} /></Field>
        <Field label="Preventive visits / year"><input type="number" {...bind('visitsPerYear', 'number')} /></Field>
        {f.id && <Field label="Status"><Select options={['Active', 'Cancelled', 'Renewed']} placeholder={false} {...bind('status')} /></Field>}
        <Field label="Scope / notes" span={2}><textarea rows={2} {...bind('notes')} placeholder={f.ours ? 'What the contract covers' : 'What the contract covers; parts excluded for this make, if any'} /></Field>
      </div>
    </Modal>
  );
}
