// Settings → Website: the client names shown under each sector on the company website.
// Saved in galleryConfig/site (public read, Admin write — see firestore.rules).
import React, { useEffect, useState } from 'react';
import { useDoc, Card, Field, act, Note } from '../ui';
import { setDoc } from '../data';

export const SITE_SECTORS = [
  ['hospitals', 'Hospitals & clinics'], ['hotels', 'Hotels & hospitality'], ['showrooms', 'Showrooms & jewellers'], ['factories', 'Factories & warehouses'],
  ['homes', 'Homes & villas'], ['apartments', 'Apartments & societies'], ['offices', 'Offices & commercial'], ['public', 'Malls, schools & public places'],
];

export default function WebsiteSettings() {
  const d = useDoc('galleryConfig', 'site');
  const [f, setF] = useState(null);
  useEffect(() => { if (f === null && d !== undefined) setF(Object.fromEntries(SITE_SECTORS.map(([k]) => [k, (d?.sectors?.[k] || []).join('\n')]))); }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return null;
  const save = () => act(async () => {
    const sectors = Object.fromEntries(SITE_SECTORS.map(([k]) => [k, f[k].split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 80)]));
    await setDoc('galleryConfig', 'site', { sectors }, true, 'Website clients');
  }, 'Saved — the website shows these now');
  return (
    <Card title="Website — clients by sector" actions={<button className="btn" onClick={save}>Save</button>}>
      <Note tone="blue">These names show on the company website when a visitor taps a sector. One client per line; add the city after a bar, e.g. <b>Samruddhi Jewellers | Mathura</b>. Only add clients who are happy to be named.</Note>
      <div className="form-grid">
        {SITE_SECTORS.map(([k, n]) => (
          <Field key={k} label={`${n} (${f[k].split('\n').filter((x) => x.trim()).length})`}>
            <textarea rows={5} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} placeholder="Client name | City" />
          </Field>
        ))}
      </div>
    </Card>
  );
}
