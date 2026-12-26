// A client is a company with a person, or just a person.
// Everywhere in the software the client is shown by the company name (clientName / clients.name);
// the person is kept in clientPerson / clients.person and prints under the company on the quotation.
import { queryOnce, updateDoc } from './data';

const hasCo = (co, name) => !!co && name !== co; // older records: company typed, name still the person's
export const personOf = (p) => (p.clientPerson != null && p.clientPerson !== '' ? p.clientPerson : hasCo(p.clientCompany, p.clientName) ? p.clientName : p.clientCompany ? '' : p.clientName || '');
export const personTitleOf = (p) => (p.personTitle != null && p.personTitle !== '' ? p.personTitle : hasCo(p.clientCompany, p.clientName) ? p.clientTitle || '' : p.clientCompany ? '' : p.clientTitle || '');
export const clientPersonOf = (c) => (c.person ? c.person : hasCo(c.company, c.name) ? c.name : c.company ? '' : c.name || '');
export const clientPersonTitleOf = (c) => (c.personTitle ? c.personTitle : hasCo(c.company, c.name) ? c.title || '' : c.company ? '' : c.title || '');

// fields for an order / enquiry
export const nameFields = (company, person, title, fallback = '') => {
  const co = (company || '').trim(), pe = (person || '').trim();
  return { clientName: co || pe || fallback, clientCompany: co, clientPerson: co ? pe : '', personTitle: co ? title || '' : '', clientTitle: co ? 'M/s.' : title || '' };
};
// fields for the client record
export const clientFields = (company, person, title) => {
  const co = (company || '').trim(), pe = (person || '').trim();
  return { name: co || pe, company: co, person: co ? pe : '', personTitle: co ? title || '' : '', title: co ? 'M/s.' : title || '' };
};

// a client's name changed: show the new name on their orders, AMCs, open jobs and complaints (issued invoices keep the old copy)
export async function renameClientEverywhere(clientId, oldName, c, skipId) {
  if (!clientId) return;
  for (const col of ['projects', 'amcs', 'visits', 'complaints']) {
    const rows = await queryOnce(col, [['clientId', '==', clientId]]).catch(() => []);
    for (const r of rows) {
      if (r.id === skipId) continue;
      if (col === 'visits' && r.status === 'Done') continue;
      const patch = {};
      if (col === 'projects') {
        if (r.clientName === oldName || hasCo(r.clientCompany, r.clientName)) Object.assign(patch, nameFields(c.company, c.person || clientPersonOf(c), c.personTitle || clientPersonTitleOf(c), c.name));
      } else if (r.clientName === oldName && oldName !== c.name) patch.clientName = c.name;
      if (Object.keys(patch).length) await updateDoc(col, r.id, patch, c.name).catch(() => {});
    }
  }
}

// one-time tidy-up for records saved before v2.37: company typed, but the person's name was the client name
export async function fixCompanyNames() {
  const clients = await queryOnce('clients', [['company', '>', '']]).catch(() => []);
  let n = 0;
  for (const c of clients) {
    if (!hasCo(c.company, c.name) || c.person) continue;
    const cf = clientFields(c.company, c.name, c.title);
    await updateDoc('clients', c.id, cf, cf.name).catch(() => {});
    await renameClientEverywhere(c.id, c.name, { ...c, ...cf });
    n++;
  }
  const projects = await queryOnce('projects', [['clientCompany', '>', '']]).catch(() => []);
  for (const p of projects) {
    if (!hasCo(p.clientCompany, p.clientName) || p.clientPerson) continue;
    await updateDoc('projects', p.id, nameFields(p.clientCompany, p.clientName, p.clientTitle), p.clientCompany).catch(() => {});
    n++;
  }
  return n;
}
