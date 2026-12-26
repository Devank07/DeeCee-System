import { clientFields, clientPersonOf, clientPersonTitleOf, renameClientEverywhere } from '../clientName';
import { ClientNo, Phone } from '../clientRef';
import PortalInvite from './PortalInvite';
import { TaskForm } from './Team';
import React, { useState } from 'react';
import { useCol, useDoc, PageHeader, Card, DataTable, Modal, Field, Select, useForm, act, go, Badge, Stat, ActivityFeed, Empty, MiniPipeline, useSettings } from '../ui';
import { addDoc, updateDoc, deleteDoc, backend, queryOnce } from '../data';
import { inr, sum, num, fmtDate, waLink, mapsLink, daysUntil, shortRef, refSortKey, addrLine, TITLES } from '../utils';
import { STATE_NAMES, stateFromGstin, stateOfCity } from '../constants';
import { nextText } from '../workflow';
import { officesOf } from '../proposal';
import { hasAny, isAdminU } from '../roles';

export function ClientForm({ client, onClose, onSaved }) {
  const company = useSettings();
  const { f, bind, setF } = useForm(client ? { ...client, person: clientPersonOf(client), personTitle: clientPersonTitleOf(client) } : { name: '', person: '', personTitle: '', contactPerson: '', phone: '', email: '', address: '', city: '', state: '', gstin: '' });
  const save = async () => {
    if (!(f.company || '').trim() && !(f.person || '').trim()) return act(async () => { throw new Error('Enter the company name or the person\'s name'); });
    const cf = clientFields(f.company, f.person, f.personTitle);
    const data = { ...cf, contactPerson: f.contactPerson || '', phone: f.phone || '', email: f.email || '', address: f.address || '', city: f.city || '', state: f.state || stateFromGstin(f.gstin), gstin: (f.gstin || '').toUpperCase(), notes: f.notes || '', ...(f.office ? { office: f.office } : {}) };
    const id = client?.id
      ? (await act(() => updateDoc('clients', client.id, data, data.name), 'Client updated'), client.id)
      : await act(() => addDoc('clients', data, data.name), 'Client added');
    // a renamed client / new phone shows on their orders and AMCs too (issued invoices keep the old copy)
    if (client?.id && (client.name !== data.name || (client.title || '') !== data.title || (client.company || '') !== data.company || clientPersonOf(client) !== data.person || clientPersonTitleOf(client) !== data.personTitle)) await renameClientEverywhere(client.id, client.name, { ...client, ...data });
    if (client?.id && client.phone !== data.phone) {
      const rows = await queryOnce('projects', [['clientId', '==', client.id]]).catch(() => []);
      for (const r of rows) if (!r.contactPhone || r.contactPhone === client.phone) await updateDoc('projects', r.id, { contactPhone: data.phone }, data.name).catch(() => {});
    }
    onSaved?.(id, data);
    onClose();
  };
  return (
    <Modal title={client?.id ? 'Edit client' : 'New client'} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Save</button></>}>
      <div className="form-grid">
        <Field label="Company name (if any)" span={2} hint="When filled, the client is shown by the company name everywhere"><input {...bind('company')} placeholder="Leave blank for a person" autoFocus /></Field>
        <Field label={(f.company || '').trim() ? "Person's name" : "Client name *"} span={2} hint={(f.company || '').trim() ? 'Prints under the company name on quotations' : 'Mr. / Mrs. / Ms. / Dr. prints before the name on quotations, invoices and PDFs'}><div className="title-row"><select className="title-sel" value={f.personTitle || ''} onChange={(e) => setF((s) => ({ ...s, personTitle: e.target.value }))} aria-label="Title"><option value="">None</option>{TITLES.filter((t) => !/^m\/s/i.test(t)).map((t) => <option key={t}>{t}</option>)}</select><input {...bind('person')} /></div></Field>
        <Field label="Contact person"><input {...bind('contactPerson')} /></Field>
        <Field label="Phone"><input {...bind('phone')} inputMode="tel" /></Field>
        <Field label="Email"><input {...bind('email')} type="email" /></Field>
        <Field label="City"><input value={f.city ?? ''} onChange={(e) => { const city = e.target.value; const st = stateOfCity(city); setF((s) => ({ ...s, city, ...(st && (!s.state || s.stateAuto) ? { state: st, stateAuto: true } : !st && s.stateAuto ? { state: '', stateAuto: false } : {}) })); }} /></Field>
        {officesOf(company).length > 1 && <Field label="Office"><Select options={officesOf(company).map((x) => x.name)} placeholder={`— ${officesOf(company)[0].name} —`} {...bind('office')} /></Field>}
        <Field label="Address" span={2}><textarea rows={2} {...bind('address')} /></Field>
        <Field label="State" hint={f.stateAuto && f.state ? 'From the city — change if needed' : ''}><Select options={STATE_NAMES} value={f.state ?? ''} onChange={(e) => setF((s) => ({ ...s, state: e.target.value, stateAuto: false }))} /></Field>
        <Field label="GSTIN"><input {...bind('gstin')} /></Field>
        <Field label="Notes" span={2}><input {...bind('notes')} /></Field>
      </div>
    </Modal>
  );
}

export default function Clients({ user, params }) {
  const clients = useCol('clients');
  const projects = useCol('projects', [['status', 'in', ['Order', 'Completed', 'On Hold', 'Enquiry']]]);
  const refsOf = (cid) => projects.filter((p) => p.clientId === cid).map((p) => p.quote?.refNo || p.quoteNo).filter(Boolean).sort((a, b) => refSortKey(a).localeCompare(refSortKey(b)));
  const firstRef = (cid) => refsOf(cid)[0] || '';
  const qnos = (cid) => refsOf(cid).map(shortRef).join(', ');
  const money = hasAny(user, 'sales', 'accounts', 'stores', 'service');
  const edit = hasAny(user, 'sales', 'accounts', 'service');
  const invoices = useCol('invoices', [['status', '==', 'Active']], money);
  const amcs = useCol('amcs');
  const [form, setForm] = useState(null);
  const id = params[0];
  if (id) {
    const c = clients.find((x) => x.id === id);
    return c ? <ClientDetail c={c} user={user} onEdit={() => setForm(c)} form={form} setForm={setForm} /> : <div className="page"><Empty>Loading…</Empty></div>;
  }
  const bal = (cid) => sum(invoices.filter((i) => i.clientId === cid), (i) => num(i.total) - num(i.paid));
  return (
    <div className="page">
      <PageHeader title="Clients" sub="Every customer with their projects, AMCs, dues and complaints in one place" actions={edit && <button className="btn" onClick={() => setForm({})}>+ New client</button>} />
      <Card pad={false}>
        <DataTable
          csvName="clients"
          empty={{ icon: 'clients', title: 'No clients yet', children: 'Add a client, or import your old client list from Settings → Import.', action: <button className="btn" onClick={() => setForm({})}>+ New client</button> }}
          rows={clients}
          onRow={(r) => go('clients/' + r.id)}
          initialSort={{ key: 'name' }}
          columns={[
            // their quotation number(s), short form: …/2866A → 2866A
            { key: 'clientNo', label: 'Client no.', render: (r) => <span className="qno">{qnos(r.id) || '—'}</span>, sortValue: (r) => refSortKey(firstRef(r.id)), csv: (r) => qnos(r.id) },
            { mobile: 'title', key: 'name', label: 'Client', render: (r) => <><b>{r.name}</b><div className="muted small">{[addrLine(r.address, r.city), r.phone].filter(Boolean).join(' · ')}</div></> , csv: (r) => r.name },
            { mobile: 'hide', key: 'phone', label: 'Phone', render: (r) => <Phone phone={r.phone} msg={`Hello ${r.contactPerson || r.name}, `} />, csv: (r) => r.phone || '' },
            { key: 'city', label: 'City' },
            { mobile: 'hide', key: 'projects', label: 'Projects', align: 'r', value: (r) => projects.filter((p) => p.clientId === r.id).length },
            { key: 'amc', label: 'AMC', render: (r) => { const a = amcs.find((x) => x.clientId === r.id && x.status === 'Active'); return a ? <Badge tone={daysUntil(a.end) < 0 ? 'red' : daysUntil(a.end) <= 30 ? 'amber' : 'green'}>{daysUntil(a.end) < 0 ? 'Expired' : 'Till ' + fmtDate(a.end)}</Badge> : <span className="muted">—</span>; }, csv: (r) => amcs.find((x) => x.clientId === r.id)?.end || '' },
            ...(money ? [{ key: 'due', label: 'Outstanding', align: 'r', value: (r) => { const b = bal(r.id); return b > 0 ? inr(b) : '—'; }, sortValue: (r) => bal(r.id), csv: (r) => bal(r.id) }] : []),
          ]}
        />
      </Card>
      {form && <ClientForm client={form.id ? form : null} onClose={() => setForm(null)} onSaved={(nid) => !form.id && go('clients/' + nid)} />}
    </div>
  );
}

function ClientDetail({ c, user, onEdit, form, setForm }) {
  const projects = useCol('projects', [['clientId', '==', c.id]]);
  const money = hasAny(user, 'sales', 'accounts', 'stores', 'service');
  const invoices = useCol('invoices', [['clientId', '==', c.id]], money);
  const payments = useCol('payments', [['clientId', '==', c.id]], money);
  const amcs = useCol('amcs', [['clientId', '==', c.id]]);
  const complaints = useCol('complaints', [['clientId', '==', c.id]]);
  const activity = useCol('activity', [['clientId', '==', c.id]]);
  const users = useCol('users', [['clientId', '==', c.id]], isAdminU(user));
  const [portal, setPortal] = useState(false);
  const [del, setDel] = useState(false);
  const [ticket, setTicket] = useState(false);
  const live = invoices.filter((i) => i.status !== 'Cancelled');
  const orders = projects.filter((p) => ['Order', 'Completed', 'On Hold'].includes(p.status));
  const orderValue = sum(orders, 'contractValue');
  const received = sum(payments, 'amount');
  const invDue = sum(live, (i) => num(i.total) - num(i.paid));
  return (
    <div className="page">
      <PageHeader
        title={c.name}
        sub={<><ClientNo clientId={c.id} /> {[c.contactPerson, c.city].filter(Boolean).join(' · ')} {c.phone && <> · <Phone phone={c.phone} msg={`Hello ${c.contactPerson || c.name}, `} /></>}</>}
        actions={<>
          <button className="btn ghost" onClick={() => go('clients')}>← All clients</button>
          {c.phone && <a className="btn ghost" href={'tel:' + c.phone}>Call</a>}
          {c.phone && <a className="btn ghost" target="_blank" rel="noreferrer" href={waLink(c.phone, `Hello ${c.contactPerson || ''}, `)}>WhatsApp</a>}
          {hasAny(user, 'sales', 'accounts', 'service') && <button className="btn ghost" onClick={onEdit}>Edit</button>}
          <button className="btn ghost" onClick={() => setTicket(true)}>+ Ticket</button>
          {hasAny(user, 'sales', 'accounts', 'service') && <button className="btn" onClick={() => setPortal(true)}>{c.portal ? 'Client portal ✓' : 'Invite to client portal'}</button>}
        </>}
      />
      <div className="stats">
        <Stat label="Orders" value={orders.length} sub={`${projects.length - orders.length} enquiries`} />
        {money && <>
          <Stat label="Order value" value={inr(orderValue)} />
          <Stat label="Received" value={inr(received)} tone="green" />
          <Stat label="Invoices due" value={inr(invDue)} tone={invDue > 0 ? 'amber' : ''} />
        </>}
      </div>
      <div className="grid-2">
        <Card title="Details">
          <dl className="dl">
            <dt>Phone</dt><dd>{c.phone || '—'}</dd>
            <dt>Email</dt><dd>{c.email || '—'}</dd>
            <dt>Address</dt><dd>{c.address ? <a href={mapsLink(c.address)} target="_blank" rel="noreferrer">{c.address}</a> : '—'}</dd>
            <dt>State</dt><dd>{c.state || '—'}</dd>
            {c.company && clientPersonOf(c) && <><dt>Person</dt><dd>{[clientPersonTitleOf(c), clientPersonOf(c)].filter(Boolean).join(' ')}</dd></>}
            <dt>GSTIN</dt><dd>{c.gstin || '—'}</dd>
            {c.notes && <><dt>Notes</dt><dd>{c.notes}</dd></>}
            {isAdminU(user) && <><dt>Portal access</dt><dd>{users.length ? users.map((u) => u.email).join(', ') : <span className="muted">Not set up</span>}</dd></>}
          </dl>
        </Card>
        <Card title="Enquiries & orders" actions={hasAny(user, 'sales') && <button className="btn ghost sm" onClick={() => go('enquiries/new/' + c.id)}>+ New enquiry</button>}>
          {projects.length === 0 ? <Empty /> : (
            <ul className="list">{projects.map((p) => (
              <li key={p.id} onClick={() => go('orders/' + p.id)} className="clickable"><div><b>{p.title}</b><div className="muted small">{p.code || p.quoteNo} · {nextText(p)}</div></div><span className="row gap"><MiniPipeline p={p} /><Badge>{p.status}</Badge></span></li>
            ))}</ul>
          )}
        </Card>
        {money && <Card title="Invoices & payments">
          {live.length === 0 ? <Empty /> : (
            <ul className="list">{live.map((i) => (
              <li key={i.id} className="clickable" onClick={() => go('billing/invoices/' + i.id)}><div><b>{i.number}</b><div className="muted small">{fmtDate(i.date)} · {inr(i.total)}</div></div><Badge>{num(i.paid) >= num(i.total) ? 'Paid' : num(i.paid) > 0 ? 'Partly Paid' : 'Unpaid'}</Badge></li>
            ))}</ul>
          )}
          {payments.length > 0 && (() => { const last = [...payments].sort((a, b) => (b.date > a.date ? 1 : -1))[0]; return <p className="muted small">Last payment: {inr(last.amount)} on {fmtDate(last.date)}</p>; })()}
        </Card>}
        <Card title="AMC & complaints">
          {amcs.map((a) => <div key={a.id} className="list-line clickable" onClick={() => go('service/amc/' + a.id)}><b>{a.number}</b> {a.type} · {fmtDate(a.start)} → {fmtDate(a.end)} <Badge tone={daysUntil(a.end) < 0 ? 'red' : 'green'}>{daysUntil(a.end) < 0 ? 'Expired' : 'Active'}</Badge></div>)}
          {complaints.slice(0, 6).map((x) => <div key={x.id} className="list-line clickable" onClick={() => go('service/complaints/' + x.id)}><Badge>{x.status}</Badge> {x.issue}</div>)}
          {!amcs.length && !complaints.length && <Empty />}
        </Card>
      </div>
      <Card title="Timeline"><ActivityFeed items={activity} /></Card>
      {form && <ClientForm client={form} onClose={() => setForm(null)} />}
      {ticket && <TaskForm user={user} onClose={() => setTicket(false)} initial={{ clientId: c.id, clientName: c.name, address: addrLine(c.address, c.city), phone: c.phone || '' }} />}
      {portal && <PortalInvite clientId={c.id} onClose={() => setPortal(false)} />}
      {isAdminU(user) && !projects.length && !invoices.length && (
        <p className="r">{del ? <button className="btn danger-btn sm" onClick={() => act(() => deleteDoc('clients', c.id, c.name), 'Client deleted').then(() => go('clients'))}>Yes, delete {c.name}</button> : <button className="link danger" onClick={() => setDel(true)}>Delete client</button>}</p>
      )}
    </div>
  );
}

function PortalLogin({ client, onClose }) {
  const { f, bind } = useForm({ email: client.email || '', password: '' });
  const create = async () => {
    if (!f.email || (f.password || '').length < 6) return act(async () => { throw new Error('Enter an email and a password of at least 6 characters'); });
    await act(() => backend().createAccount({ email: f.email, password: f.password, name: client.name, role: 'client', roles: ['client'], clientId: client.id }), 'Portal login created');
    onClose();
  };
  return (
    <Modal title="Create client portal login" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={create}>Create login</button></>}>
      <p className="muted">The client will be able to see their project progress, invoices, payments, AMC and raise complaints. Share these details with them.</p>
      <div className="form-grid">
        <Field label="Login email"><input type="email" {...bind('email')} /></Field>
        <Field label="Temporary password" hint="At least 6 characters"><input {...bind('password')} /></Field>
      </div>
    </Modal>
  );
}
