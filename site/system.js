// Photos from the system's client gallery (Company OS → Client gallery). Visible photos only; pinned ones first.
// The list carries the small copy (thumb); the full-size copy (galleryFull) is fetched when a photo is shown large.
import { collection, doc, getDoc, getDocs, query, where, limit } from 'firebase/firestore/lite';
import { enhance, idle } from './enhance';

// gallery category → the website's photo filters
const TAG = { cabins: 'cabin', doors: 'door', home: 'cabin', capsule: 'glass', hospital: 'special', goods: 'special', panels: 'panel', finishes: 'cabin', projects: 'cabin' };
const isImg = (s) => typeof s === 'string' && s.startsWith('data:image/');

export async function systemPhotos(db, max = 48) {
  const [pinned, rest] = await Promise.all([
    getDocs(query(collection(db, 'gallery'), where('hidden', '==', false), where('pin', '==', true), limit(max))),
    getDocs(query(collection(db, 'gallery'), where('hidden', '==', false), limit(max))),
  ]);
  const seen = new Set(), out = [];
  for (const d of [...pinned.docs, ...rest.docs]) {
    const p = d.data();
    if (seen.has(d.id) || p.type === 'video' || !isImg(p.thumb)) continue;
    seen.add(d.id);
    out.push({ id: d.id, sys: true, cat: p.cat || 'projects', finish: p.finish || '', pin: !!p.pin, at: p.at || 0,
      alt: p.title || p.desc || '', code: p.code || '', tag: TAG[p.cat] || 'cabin', raw: p.thumb, src: p.thumb, w: p.w || 0, h: p.h || 0 });
  }
  out.sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.at - a.at);
  return out.slice(0, max);
}

// enhance the small copies, a few at a time, so the page stays smooth
export async function enhanceAll(list, onEach) {
  for (const p of list) {
    try { p.src = await enhance(p.raw, { sharpen: 0.35, maxSide: 900 }); onEach?.(p); } catch { /* keep the original */ }
    await idle();
  }
}

// the full-size copy, enhanced, for the big views — remembered once made
const full = new Map();
export function fullOf(db, p) {
  if (!p?.sys) return Promise.resolve(p?.big || p?.src);
  if (!full.has(p.id)) {
    full.set(p.id, getDoc(doc(db, 'galleryFull', p.id))
      .then((d) => (isImg(d.data()?.data) ? enhance(d.data().data, { sharpen: 0.5 }) : p.src))
      .catch(() => p.src));
  }
  return full.get(p.id);
}
