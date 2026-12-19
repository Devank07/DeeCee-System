import React, { useState } from 'react';
import { addDoc, updateDoc, deleteDoc, me } from '../data';
import { useCol, Card, Badge, Modal, Field, Select, act, useForm, DataTable, Stat, Note } from '../ui';
import { inr, num, sum, today, addDays, fmtDate } from '../utils';
import { PAY_MODES } from '../constants';
import { useOfficeView, inOfficeView, officeOf } from '../office';

/* ================= MONEY GOING OUT =================
   Bills and expenses (supplier bills, rent, transport, fuel…), plus what is already in the system:
   salaries marked paid and costs added on client tabs. Monthly money in vs out, per office. */

export const EXP_TYPES = ['Supplier / material bill', 'Site labour / subcontract', 'Transport & freight', 'Salary & wages (not in salary slips)', 'Rent', 'Electricity, phone & internet', 'Office expenses', 'Travel & fuel', 'Taxes & fees', 'Repairs & tools', 'Other'];
const ym = (d) => String(d || '').slice(0, 7);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ymLabel = (k) => MON[Number(k.slice(5, 7)) - 1] + ' ' + k.slice(0, 4);

export default function MoneyOut({ payments }) {
  const from = addDays(today(), -400);
  const ov = useOfficeView();
  const filt = (rows) => (ov.multi && ov.view !== 'all' ? rows.filter(inOfficeView) : rows);
  const expenses = filt(useCol('expenses', [['date', '>=', from]]));
  const slips = useCol('payslips', []).filter((s) => s.paid || s.paidOn);
  const costs = filt(useCol('orderCosts', [['date', '>=', from]]));
  const [form, setForm] = useState(null);
  const [month, setMonth] = useState(ym(today()));
  const [view, setView] = useState('list');

  // one list of everything that went out
  const out = [
    ...expenses.map((e) => ({ id: 'e' + e.id, src: 'Bill / expense', date: e.status === 'Unpaid' ? e.date : e.paidOn || e.date, what: e.category, who: e.payee, amount: num(e.amount), unpaid: e.status === 'Unpaid', e })),
    ...(ov.view === 'all' || !ov.multi ? slips.map((s) => ({ id: 's' + s.id, src: 'Salary slip', date: s.paidOn || (s.month + '-28'), what: 'Salary ' + s.month, who: s.staffName, amount: num(s.net) })) : []),
    ...costs.map((c) => ({ id: 'c' + c.id, src: 'Cost on client tab', date: c.date, what: c.category, who: c.paidTo || c.clientName, amount: num(c.amount), note: c.clientName })),
  ];
  const paidOut = out.filter((x) => !x.unpaid);
  const unpaid = expenses.filter((e) => e.status === 'Unpaid').sort((a, b) => (a.dueDate || a.date).localeCompare(b.dueDate || b.date));
  const thisMonth = paidOut.filter((x) => ym(x.date) === month);
  const inMonth = sum(payments.filter((p) => ym(p.date) === month), 'amount');

  // last 12 months, money in vs out
  const months = [];
  for (let i = 11; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); months.push(d.toISOString().slice(0, 7)); }
  const rows = months.map((m) => ({ m, inn: sum(payments.filter((p) => ym(p.date) === m), 'amount'), out: sum(paidOut.filter((x) => ym(x.date) === m), 'amount') }));
  const top = Math.max(1, ...rows.map((r) => Math.max(r.inn, r.out)));
  const byType = Object.entries(thisMonth.reduce((m, x) => { m[x.what.startsWith('Salary') ? 'Salaries' : x.what] = (m[x.what.startsWith('Salary') ? 'Salaries' : x.what] || 0) + x.amount; return m; }, {})).sort((a, b) => b[1] - a[1]);

  return (
    <>
      <div className="stats">
        <Stat label={`Money in · ${ymLabel(month)}`} value={inr(inMonth)} tone="green" />
        <Stat label={`Money out · ${ymLabel(month)}`} value={inr(sum(thisMonth, 'amount'))} tone="amber" />
        <Stat label="Difference" value={inr(inMonth - sum(thisMonth, 'amount'))} tone={inMonth >= sum(thisMonth, 'amount') ? 'green' : 'red'} />
        <Stat label="Bills to pay" value={inr(sum(unpaid, 'amount'))} sub={`${unpaid.length} unpaid${unpaid.some((e) => e.dueDate && e.dueDate < today()) ? ' · some overdue' : ''}`} tone={unpaid.length ? 'red' : ''} />
      </div>
      <div className="row between wrap" style={{ gap: 8 }}>
        <div className="row gap wrap">
          <select className="mo-month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month">{[...months].reverse().map((m) => <option key={m} value={m}>{ymLabel(m)}</option>)}</select>
          <div className="chips"><button className={'chip' + (view === 'list' ? ' on' : '')} onClick={() => setView('list')}>This month</button><button className={'chip' + (view === 'year' ? ' on' : '')} onClick={() => setView('year')}>12 months</button></div>
        </div>
        <button className="btn" onClick={() => setForm({})}>+ Add bill / expense</button>
      </div>

      {unpaid.length > 0 && <Card title={<>Bills to pay <Badge tone="red">{unpaid.length}</Badge></>}>
        <div className="mo-unpaid">{unpaid.map((e) => <div key={e.id} className={'row between wrap mo-bill' + (e.dueDate && e.dueDate < today() ? ' late' : '')}>
          <span><b>{e.payee || e.category}</b> <span className="muted small">{e.category}{e.billNo ? ' · bill ' + e.billNo : ''}{e.dueDate ? ' · due ' + fmtDate(e.dueDate) : ''}</span></span>
          <span className="row gap"><b>{inr(e.amount)}</b><button className="btn sm" onClick={() => setForm({ ...e, payNow: true })}>Mark paid</button></span>
        </div>)}</div>
      </Card>}

      {view === 'year' ? (
        <Card title="Money in vs money out — last 12 months">
          <div className="mo-chart" role="table" aria-label="Money in and out by month">
            {rows.map((r) => <div key={r.m} className="mo-row" role="row">
              <span className="mo-m" role="cell">{ymLabel(r.m)}</span>
              <span className="mo-bars" role="cell"><i className="in" style={{ width: (r.inn / top) * 100 + '%' }} title={'In ' + inr(r.inn)} /><i className="out" style={{ width: (r.out / top) * 100 + '%' }} title={'Out ' + inr(r.out)} /></span>
              <span className="mo-v small" role="cell"><span className="green-text">{inr(r.inn)}</span> / <span>{inr(r.out)}</span> = <b className={r.inn - r.out < 0 ? 'danger-text' : ''}>{inr(r.inn - r.out)}</b></span>
            </div>)}
          </div>
          <p className="muted small"><span className="mo-key in" /> Money in (payments received) <span className="mo-key out" /> Money out (bills paid, salaries, costs on client tabs)</p>
        </Card>
      ) : (<>
        {byType.length > 0 && <Card title={`Where the money went · ${ymLabel(month)}`}>
          <div className="mo-types">{byType.map(([k, v]) => <div key={k} className="row between"><span>{k}</span><b>{inr(v)}</b></div>)}</div>
        </Card>}
        <Card pad={false}>
          <DataTable csvName={'money-out-' + month} rows={thisMonth.sort((a, b) => b.date.localeCompare(a.date))} searchable
            onRow={(x) => x.e && setForm(x.e)}
            empty={{ icon: 'billing', title: 'Nothing paid out this month yet', children: 'Add bills and expenses with “+ Add bill / expense”. Salaries marked paid and costs added on client tabs show here by themselves.' }}
            columns={[
              { key: 'date', label: 'Date', value: (x) => fmtDate(x.date), sortValue: (x) => x.date },
              { key: 'what', label: 'For', render: (x) => <>{x.what}<div className="muted small">{x.who}{x.note && x.note !== x.who ? ' · ' + x.note : ''}</div></>, csv: (x) => x.what },
              { key: 'src', label: 'From', render: (x) => <Badge tone={x.src === 'Bill / expense' ? 'blue' : 'grey'}>{x.src}</Badge>, csv: (x) => x.src },
              { key: 'amount', label: 'Amount', align: 'r', value: (x) => inr(x.amount), sortValue: (x) => x.amount, csv: (x) => x.amount },
            ]} />
        </Card>
      </>)}
      {form && <ExpenseForm e={form} onClose={() => setForm(null)} />}
    </>
  );
}

function ExpenseForm({ e, onClose }) {
  const edit = !!e.id;
  const projects = useCol('projects', [['status', 'in', ['Order', 'Completed', 'On Hold']]]);
  const offices = useOfficeView().names;
  const { f, bind } = useForm({
    date: e.date || today(), category: e.category || EXP_TYPES[0], payee: e.payee || '', billNo: e.billNo || '', amount: e.amount || '', gstAmt: e.gstAmt || '',
    status: e.payNow ? 'Paid' : e.status || 'Paid', dueDate: e.dueDate || addDays(today(), 15), paidOn: e.paidOn || today(), mode: e.mode || PAY_MODES[0], ref: e.ref || '',
    projectId: e.projectId || '', office: e.office || '', note: e.note || '',
  });
  const save = () => act(async () => {
    if (!num(f.amount)) throw new Error('Enter the amount');
    if (!f.payee.trim() && f.category === EXP_TYPES[0]) throw new Error('Enter the supplier name');
    const p = projects.find((x) => x.id === f.projectId);
    const data = { ...f, amount: num(f.amount), gstAmt: num(f.gstAmt), payee: f.payee.trim(), clientName: p?.clientName || '', projectCode: p?.code || '',
      office: f.office || (p ? officeOf(p) : '') || undefined, paidOn: f.status === 'Paid' ? f.paidOn : null, dueDate: f.status === 'Unpaid' ? f.dueDate : null, by: e.by || me()?.name || '' };
    if (!data.office) delete data.office;
    if (edit) await updateDoc('expenses', e.id, data, data.payee || data.category);
    else await addDoc('expenses', data, data.payee || data.category);
    onClose();
  }, edit ? 'Saved' : 'Added');
  return (
    <Modal title={edit ? 'Bill / expense' : 'Add a bill or expense'} onClose={onClose} footer={<>
      {edit && <button className="btn ghost danger" onClick={() => act(() => deleteDoc('expenses', e.id, e.payee || e.category), 'Deleted').then(onClose)}>Delete</button>}
      <span className="spacer" /><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Save</button></>}>
      <div className="form-grid">
        <Field label="What for"><Select options={EXP_TYPES} placeholder={false} {...bind('category')} /></Field>
        <Field label="Paid to / supplier"><input {...bind('payee')} placeholder="e.g. Sharp Motors, landlord" /></Field>
        <Field label="Amount incl. GST (₹) *"><input type="number" inputMode="numeric" {...bind('amount')} /></Field>
        <Field label="of which GST (₹)" hint="For the CA — optional"><input type="number" inputMode="numeric" {...bind('gstAmt')} /></Field>
        <Field label="Bill date"><input type="date" {...bind('date')} /></Field>
        <Field label="Bill no."><input {...bind('billNo')} /></Field>
        <Field label="Paid?"><Select options={['Paid', 'Unpaid']} placeholder={false} {...bind('status')} /></Field>
        {f.status === 'Unpaid'
          ? <Field label="Pay by"><input type="date" {...bind('dueDate')} /></Field>
          : <><Field label="Paid on"><input type="date" {...bind('paidOn')} /></Field><Field label="Paid by"><Select options={PAY_MODES} placeholder={false} {...bind('mode')} /></Field><Field label="UTR / cheque no."><input {...bind('ref')} /></Field></>}
        <Field label="For a client's order (optional)" span={2} hint="Then it also counts in that order's costs & profit. If the material already has a purchase order, leave the order empty">
          <Select options={projects.map((p) => ({ value: p.id, label: `${p.clientName} · ${p.code || p.quoteNo || ''}` }))} placeholder="— Not for one order —" {...bind('projectId')} />
        </Field>
        {offices.length > 1 && !f.projectId && <Field label="Office"><Select options={offices} placeholder="— choose —" {...bind('office')} /></Field>}
        <Field label="Note" span={2}><input {...bind('note')} /></Field>
      </div>
      {e.payNow && <Note tone="blue">Check the date and how it was paid, then Save.</Note>}
    </Modal>
  );
}

// on a client tab's Costs & profit: bills entered in Money going out for this order
export function useOrderExpenses(projectId) {
  return useCol('expenses', [['projectId', '==', projectId]]);
}
