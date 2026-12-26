import { personOf, personTitleOf } from '../clientName';
import { orderGstOf, orderValueEx } from '../workflow';
import { warrantyLines } from '../proposal';
import { waText } from '../prefs';
import { cleanScope } from '../proposal';
import React from 'react';
import { PrintFrame, logoUrl, useSettings, useDoc } from '../ui';
import { num, inr, titled, pct } from '../utils';
import { KEY_FEATURES, CLIENT_SCOPE, wordsUpper, stateAbbr, officesOf, isClientPipeShaft, PIPE_SCOPE_LINE } from '../proposal';
import { heightClassOf } from '../constants';

const dmy = (d) => { const x = new Date(d || Date.now()); return `${String(x.getDate()).padStart(2, '0')}.${String(x.getMonth() + 1).padStart(2, '0')}.${x.getFullYear()}`; };
const up = (s) => String(s || '').toUpperCase();
const money = (n) => '₹ ' + Number(Math.round(num(n))).toLocaleString('en-IN') + '/-';
const dotted = (abbr) => abbr.split('').join('.');
const boldPart = (text, re) => String(text || '').split(re).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part));
const titleCase = (s) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
// Only items that are ticked are printed (unticked = not included)
const included = (std, map = {}) => [...std, ...Object.keys(map).filter((k) => !std.includes(k))].filter((k) => map[k] !== false && String(k).trim());

function Sheet({ company, page, total, refNo, children }) {
  return (
    <section className="sheet">
      <header className="sh-head">
        <img src={logoUrl} alt="Dee Cee Elevators" className="sh-logo" />
        <div className="sh-co">
          <div className="sh-name">{up(company.name)}</div>
          <div className="sh-tag">{company.tagline}</div>
        </div>
        <div className="sh-ref">{page > 1 && refNo ? <><span>Ref.</span><br />{refNo}</> : null}</div>
      </header>
      <div className="sh-rule" />
      <div className="sh-body">{children}</div>
      <footer className="sh-foot">
        <div className="sh-rule thin" />
        <div className="sh-foot-row">
          <span>{company.address}</span>
          <span>{company.website}&nbsp;&nbsp;|&nbsp;&nbsp;{company.phone}</span>
          <span className="sh-page">Page {page} of {total}</span>
        </div>
      </footer>
    </section>
  );
}

// company line: "M/S. ABC BUILDERS PVT. LTD." (M/s. added unless typed)
const coLine = (p) => { const c = (p.clientCompany || '').trim(); return c ? up(/^m\/s\.?\s/i.test(c) ? c : 'M/s. ' + c) : ''; };

function ClientBlock({ p, x, name }) {
  const city = up(p.siteCity || '');
  return (
    <div className="pp-client">
      {coLine(p) && <b>{coLine(p)}</b>}
      {(name || !coLine(p)) && <b>{up(name || p.clientName)}</b>}
      {x.buildingType && <span>{up(x.buildingType)}</span>}
      {(p.siteAddress || '').split('\n').filter(Boolean).map((l, i) => <span key={i}>{up(l)}</span>)}
      {city && <span>{city} ({dotted(stateAbbr(p.siteState))}) INDIA</span>}
      {p.contactPhone && <span>MOB: {p.contactPhone}</span>}
    </div>
  );
}

const H = ({ children }) => <div className="pp-h"><span>{children}</span></div>;

export default function ProposalDoc({ p, onClose, clientView }) {
  const company = useSettings();
  const staffSales = useDoc('staff', clientView ? null : p.salesBy || null);
  const sales = staffSales || p.contacts?.sales || null;
  const x = p.proposal || {};
  const q = p.quote || {};
  // Mr. / Mrs. / M/s. before the name: from the enquiry, else the client record
  const cl = useDoc('clients', p.clientTitle === undefined ? p.clientId || null : null);
  // the person prints under the company (M/s. line); without a company the client's own name prints
  const cName = titled(p.clientTitle === undefined ? cl?.title : personTitleOf(p), personOf(p));
  const aName = titled(x.architectTitle === 'None' ? '' : x.architectTitle, x.architect);
  const refNo = q.refNo || p.quoteNo;
  const items = (q.items || []).filter((it) => it.desc || num(it.rate));
  const quoted = items.reduce((s, it) => s + num(it.qty) * num(it.rate), 0) - num(q.discount);
  // once the order is confirmed the quotation shows what was agreed: order value, its GST and its payment stages
  const ordered = !!p.orderConfirmedAt && num(p.contractValue) > 0;
  const gst = ordered ? orderGstOf(p) : num(q.gstRate ?? 18);
  const subtotal = ordered ? orderValueEx(p) : quoted;
  // after the order, when the agreed price differs from the quoted lines, print the lines without amounts and the agreed price as the total — no "discount" rows
  const hideLines = ordered && Math.abs(quoted - subtotal) >= 1;
  const intra = company.state && p.siteState ? company.state === p.siteState : false;
  const gstText = intra ? `CGST ${pct(gst / 2)}% + SGST ${pct(gst / 2)}% extra` : `IGST ${pct(gst)}% extra`;
  const kind = (x.liftKind || 'PASSENGER').replace(' / STRETCHER', '');
  const signLines = (sales?.quoteSignature || [sales?.name || p.salesName, sales?.phone && 'Mobile: ' + sales.phone, sales?.email && 'Email: ' + sales.email].filter(Boolean).join('\n')).split('\n').filter((l) => l.trim());
  // quotations made before offices existed use the first office in Settings
  const officeAddress = x.officeName === undefined ? officesOf(company)[0]?.address : x.officeAddress;
  const prevList = (p.revisions || []).filter((r) => r.refNo !== refNo);
  const prev = Number(q.rev) > 0 ? prevList.slice(-1)[0]?.refNo : null;
  const fileName = `${p.clientCompany ? up(p.clientCompany.replace(/^m\/s\.?\s*/i, '')) + ' ' : ''}${up(cName)} - ${up((p.siteAddress || '').split('\n')[0])} ${String(refNo || '').split('/').pop()}`.trim();
  const features = included(KEY_FEATURES, x.features);
  const clientScope0 = included(CLIENT_SCOPE, cleanScope(x.clientScope));
  const clientScope = isClientPipeShaft(x) && !clientScope0.includes(PIPE_SCOPE_LINE) ? [PIPE_SCOPE_LINE, ...clientScope0] : clientScope0;
  const T = 4;
  const row = (label, value) => (value ? <tr><th>{label}</th><td>{value}</td></tr> : null);
  const sheet = (n, body) => <Sheet company={company} page={n} total={T} refNo={refNo}>{body}</Sheet>;

  return (
    <PrintFrame title={'Quotation ' + refNo} fileName={fileName} onClose={onClose}
      whatsapp={{ phone: p.contactPhone, text: waText('quote', { client: p.contactPerson || cName, ref: refNo, lift: p.title || 'the elevator', amount: subtotal ? money(subtotal) + ' + GST' : '', me: sales?.name || p.salesName || '', company: company.letterName || 'Dee Cee Elevators' }, `Dear ${p.contactPerson || cName}, thank you for your enquiry. Please find attached our proposal ${refNo} for ${p.title || 'the elevator'}${subtotal ? ` — ${money(subtotal)} + GST` : ''}. Happy to answer any questions. — ${sales?.name || p.salesName || company.letterName || 'Dee Cee Elevators'}${sales?.phone ? ', ' + sales.phone : ''}`) }}>
      <div className="sheets">
        {/* PAGE 1 — covering letter */}
        {sheet(1, <>
          <div className="pp-title">Proposal for Supply, Installation &amp; Commissioning of {titleCase(kind)} Elevator</div>
          <div className="pp-letterhead">
            <div>
              <div className="pp-to">To,</div>
              <ClientBlock p={p} x={x} name={cName} />
            </div>
            <table className="pp-refbox"><tbody>
              <tr><th>Ref No.</th><td>{refNo}</td></tr>
              <tr><th>Date</th><td>{dmy(q.date)}</td></tr>
              {prev && <tr><th>Supersedes</th><td>{prev}</td></tr>}
              <tr><th>Valid till</th><td>{dmy(q.validTill)}</td></tr>
            </tbody></table>
          </div>
          <div className="pp-subject">Subject: Proposal for {titleCase(kind)} Elevator{heightClassOf(x.carH, x.entH) ? ` — ${heightClassOf(x.carH, x.entH).n.toUpperCase()} Cabin Height` : ''}</div>
          <p>Dear Sir / Madam,</p>
          <p>We thank you for the opportunity to submit our proposal for the supply, installation, and commissioning of an elevator at your esteemed property.</p>
          <p><b>{company.letterName || company.name}</b> is committed to delivering reliable, safe, and aesthetically superior vertical mobility solutions. Our systems are engineered using advanced technology and designed to meet modern performance standards.</p>
          <p>We are confident that our proposal aligns with your requirements and look forward to a long-term association.</p>
          <p className="pp-tight">Please find enclosed the following:</p>
          <ul className="pp-list"><li>Technical Specifications</li><li>Price &amp; Scope of Work</li><li>Commercial Terms &amp; Conditions</li></ul>
          <p>We are sure that you will find this proposal acceptable. If you need any further information, please contact me.</p>
          <p>Yours sincerely,</p>
          <div className="pp-for"><b>For {company.shortName || company.name}</b></div>
          <div className="pp-sign-lines">
            {signLines.map((l, i) => <div key={i} className={i === 0 ? 'nm' : ''}>{l}</div>)}
            {officeAddress && <div>Office: {officeAddress}</div>}
            <div>Visit us: {company.website}</div>
          </div>
        </>)}

        {/* PAGE 2 — technical specifications */}
        {sheet(2, <>
          <H>Technical Specifications</H>
          <div className="pp-two">
            <ClientBlock p={p} x={x} name={cName} />
            <table className="pp-mini"><tbody>
              {x.architect && <tr><th>Architect</th><td>{up(aName)}</td></tr>}
              {x.siteSupervisor && <tr><th>Site Supervisor</th><td>{x.siteSupervisor}</td></tr>}
              {x.siteVisit && <tr><th>Site Visit</th><td>{x.siteVisit}</td></tr>}
            </tbody></table>
          </div>
          <table className="pp-spec">
            <tbody>
              {row('Type', <>{x.origin} {x.liftKind} LIFT — <b>{x.drive}</b> TYPE</>)}
              {row('No. of Lifts', <b>{String(x.lifts || 1).padStart(2, '0')}</b>)}
              {row('Capacity & Load', <><b>{x.persons}</b> Persons / <b>{x.capacityKg}</b> kg</>)}
              {row('Speed', <><b>{x.speed}</b> mps</>)}
              {row('Travel / Rise', x.travel ? <>Approx. <b>{x.travel}</b> mtr</> : null)}
              {row('Floors / Openings', x.floors ? <><b>{x.floors}</b>{x.stops ? ` (${x.stops} Stops / ${x.openingsN || x.stops} Openings)` : ''}{x.openings ? ` — ${x.openings}` : ''}</> : null)}
              {row('Machine', x.machine ? boldPart(x.machine, /^(\S+ \S+)/) : null)}
              {row('Drive & Control', x.control)}
              {row('Operation', x.operation)}
              {row('Required Shaft Size', (x.shaftW || x.pit || x.overhead) ? <>
                {x.shaftW && <div>Hoistway: <b>{x.shaftW} mm</b> wide × <b>{x.shaftD} mm</b> deep</div>}
                {x.pit && <div>Pit depth: <b>{x.pit} mm</b></div>}
                {x.overhead && <div>Overhead: <b>{x.overhead} mm</b>{x.overheadNote ? ` (${x.overheadNote})` : ''}</div>}
              </> : null)}
              {row('Shaft Construction', (x.shaftType || x.shaftNote) ? <>
                {x.shaftType && <div><b>{up(x.shaftType)}</b></div>}
                {x.shaftNote && <div>{x.shaftNote}</div>}
              </> : null)}
              {heightClassOf(x.carH, x.entH) && row('Elevator Height', <b>{heightClassOf(x.carH, x.entH).n.toUpperCase()} CABIN</b>)}
              {row('Car Size', x.carW || x.carD ? <>{x.carW ? <><b>{x.carW}</b> W</> : null}{x.carW && x.carD ? ' × ' : ''}{x.carD ? <><b>{x.carD}</b> D</> : null}{x.carH ? <> × <b>{x.carH}</b> H</> : null} mm approx. (as per GAD)</> : <>{x.carH ? <><b>{x.carH}</b> H mm, </> : null}width × depth as per GAD (after site measurement)</>)}
              {row('Clear Entrance', x.entW ? <><b>{x.entW}</b> W × <b>{x.entH}</b> H mm</> : null)}
              {row('Door Operation / Type', x.door ? boldPart(x.door, /(Full Glass Door|Half Glass Door|Solid Door|Glass Door|SS Hairline Door|SS Door|Swing Door|Collapsible Door)/) : null)}
              {row('Lift Colour (Car + Doors)', x.color ? <b>{up(x.color)}</b> : null)}
              {row('Car Design', (x.panels || x.ceiling || x.flooring) ? <>
                {x.panels && <div>Car panels: {boldPart(x.panels, /^(\S+)/)}</div>}
                {x.ceiling && <div>False ceiling: {x.ceiling}</div>}
                {x.flooring && <div>Flooring: {x.flooring} {x.flooringNote && <span className="pp-note">{x.flooringNote}</span>}</div>}
              </> : null)}
              {row('LOP / COP', x.lopcop || x.accessDevice ? <>{x.lopcop && <b>{x.lopcop}</b>}{x.accessDevice && <div>With Biometric / Numeric / Card access device (one combined unit)</div>}</> : null)}
              {row('Power Supply', <><div>Main: {x.powerMain}</div><div>Lighting: {x.powerLight}</div></>)}
            </tbody>
          </table>
          {features.length > 0 && <>
            <H>Key Features</H>
            <ul className="pp-ticks">{features.map((f) => <li key={f}>{f}</li>)}</ul>
          </>}
        </>)}

        {/* PAGE 3 — price & commercial terms */}
        {sheet(3, <>
          <H>Project Cost Summary</H>
          <table className="pp-cost">
            <thead><tr><th>Description</th><th className="r">Amount</th></tr></thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={i}>
                  <td>{it.desc}{num(it.qty) > 1 && <span className="pp-note"> — {num(it.qty)} Nos × {inr(it.rate)}</span>}</td>
                  <td className="r">{hideLines ? null : <b>{money(num(it.qty) * num(it.rate))}</b>}</td>
                </tr>
              ))}
              {num(q.discount) > 0 && !ordered && <tr><td>Less: special discount</td><td className="r"><b>− {money(q.discount)}</b></td></tr>}
            </tbody>
            <tfoot>
              <tr><td><b>{hideLines ? 'Order price agreed (excluding GST)' : 'Total (excluding GST)'}</b>{hideLines && p.orderRef ? <span className="pp-note"> — PO {p.orderRef}</span> : null}<div className="pp-words">Rupees {titleCase(wordsUpper(subtotal))}</div></td><td className="r"><b className="pp-big">{money(subtotal)}</b></td></tr>
              <tr className="pp-gst"><td colSpan={2}>+ <b>{gstText}</b>{x.freightNote ? ` · ${x.freightNote}` : ''}</td></tr>
              {ordered && <tr><td><b>Order value (including GST)</b><div className="pp-words">Rupees {titleCase(wordsUpper(num(p.contractValue)))}</div></td><td className="r"><b className="pp-big">{money(num(p.contractValue))}</b></td></tr>}
            </tfoot>
          </table>

          <H>Annual Maintenance Contract (AMC)</H>
          <p className="pp-tight">After the first 12 months of free maintenance, the AMC is applicable as follows:</p>
          <table className="pp-amc"><tbody>
            <tr><td>Without material</td><td className="r"><b>{x.amcWithout}%</b> of the order value per year</td></tr>
            <tr><td>Comprehensive</td><td className="r"><b>{x.amcComp}%</b> of the order value per year</td></tr>
          </tbody></table>
          <p className="pp-small">The AMC covers routine maintenance, periodic inspections and servicing for smooth and safe operation. Detailed AMC terms and scope are provided at the time of the AMC agreement.</p>

          <H>Commercial Terms</H>
          <div className="pp-terms-grid">
            <div>
              <div className="pp-h3">Payment Terms</div>
              <table className="pp-pay"><tbody>{(ordered && p.milestones?.length ? p.milestones.map((m) => ({ percent: m.percent, label: m.name })) : x.payTerms || []).map((t, i) => <tr key={i}><td className="pct">{t.percent}%</td><td>{t.label}</td></tr>)}</tbody></table>
            </div>
            <div>
              <div className="pp-h3">Delivery Timeline</div>
              <p className="pp-small">{x.delivery}</p>
              <div className="pp-h3">Warranty &amp; Maintenance</div>
              <ul className="pp-list">{warrantyLines(x).map((w, i) => <li key={i}>{w}</li>)}</ul>
            </div>
          </div>
        </>)}

        {/* PAGE 4 — scope, terms, sign-off, bank */}
        {sheet(4, <>
          <H>Scope of Work</H>
          <div className="pp-scope">
            <div>
              <div className="pp-h3">Our Scope</div>
              <ul className="pp-ticks one">{(x.ourScope || []).filter((s) => s.trim()).map((s, i) => <li key={i}>{s}</li>)}</ul>
            </div>
            <div>
              <div className="pp-h3">Client Scope</div>
              <ol className="pp-ol">{clientScope.map((s) => <li key={s}>{s}</li>)}</ol>
            </div>
          </div>
          <H>Important Terms &amp; Conditions</H>
          <ul className="pp-list">{(x.terms || []).filter((t) => t.trim()).map((t, i) => <li key={i}>{boldPart(t, /(\d+ days)/)}</li>)}</ul>
          <div className="pp-signoff">
            <div className="pp-sbox">
              <div className="pp-lbl"><b>For {company.shortName || company.name}</b></div>
              <div className="pp-sig">{company.signature && <img src={company.signature} alt="Authorised signature" />}</div>
              <div className="pp-cap">Authorised Signatory</div>
            </div>
            <div className="pp-sbox">
              <div className="pp-lbl"><b>Accepted by Client</b></div>
              <div className="pp-sig" />
              <div className="pp-cap">Signature with seal &amp; date</div>
            </div>
          </div>
          {company.bank && (
            <div className="pp-bank">
              <div className="pp-bank-h">Our Bank Details</div>
              {company.bank.split('\n').filter(Boolean).map((l, i) => <div key={i}>{l}</div>)}
            </div>
          )}
        </>)}
      </div>
    </PrintFrame>
  );
}
