// Company website. The page is a building: each section is a floor, and the lift panel (COP) on the left — at the
// bottom on phones — shows the floor you are on and takes you to any floor.
// Photos come from two places: the system's client gallery (system.js — the office's own uploads, used first, enhanced
// in the browser) and the company's Cloudinary (media.js — enhanced by Cloudinary). Videos come from Cloudinary. Forms land in the Company OS (collection webRequests, see firestore.rules).
// Client names per sector: galleryConfig/site (Settings → Website). WhatsApp number: galleryConfig/main.
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, doc, getDoc, addDoc, serverTimestamp } from 'firebase/firestore/lite';
import { firebaseConfig } from '../src/firebaseConfig';
import { PHOTOS, P, VIDEOS, img, imgBig, vid, poster, plain } from './media';
import { systemPhotos, enhanceAll, fullOf } from './system';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = () => innerWidth <= 760;
const wait = (ms) => new Promise((r) => setTimeout(r, calm ? 0 : ms));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const db = getFirestore(initializeApp(firebaseConfig));
$('yr').textContent = new Date().getFullYear();
// if Cloudinary ever refuses an enhancement, show the plain photo or video instead
document.addEventListener('error', (e) => {
  const el = e.target; if (!el || !['IMG', 'VIDEO'].includes(el.tagName)) return;
  const u = el.currentSrc || el.src; if (u && plain(u) !== u) { el.src = plain(u); if (el.poster) el.poster = plain(el.poster); }
}, true);

/* ---------- the photo pool: the office's own photos first, then ours on Cloudinary ---------- */
let SYS = [];
const used = new Set();
const cloud = (i) => ({ cl: i, alt: P(i).alt, tag: P(i).tag });
// the first system photo that fits and is not shown elsewhere yet
const pickSys = (test) => { const p = SYS.find((x) => !used.has(x.id) && test(x)); if (p) used.add(p.id); return p || null; };
const srcOf = (it, w, h) => (it.sys ? it.src : img(P(it.cl).p, w, h));
// put a photo in an <img>; system photos are swapped for their full-size copy once it arrives
function put(el, it, w, h, sharp) {
  el.src = srcOf(it, w, h);
  if (it.sys && sharp) fullOf(db, it).then((u) => { if (el.dataset.for === it.id) el.src = u; });
  el.dataset.for = it.sys ? it.id : '';
}
// photos waiting for their full-size copy until they come near the screen
const sharpIo = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return; sharpIo.unobserve(e.target);
  const it = SYS.find((x) => x.id === e.target.dataset.for); if (it) fullOf(db, it).then((u) => { e.target.src = u; });
}), { rootMargin: '0px 400px 300px 400px' });
const ready = Promise.race([
  systemPhotos(db).then(async (list) => { SYS = list; await enhanceAll(list.slice(0, 16)); enhanceAll(list.slice(16), (p) => document.querySelectorAll(`img[data-for="${p.id}"][data-small]`).forEach((im) => { if (im.src === p.raw) im.src = p.src; })); }).catch(() => {}),
  new Promise((r) => setTimeout(r, 5000)),
]);

/* ---------- one loop for everything that follows the scroll ---------- */
const onFrame = [];
let ticking = false;
const frame = () => { ticking = false; onFrame.forEach((f) => f()); };
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
const onResize = [];
addEventListener('resize', () => { onResize.forEach((f) => f()); frame(); });

/* ---------- top bar ---------- */
const top = $('top');
let lastY = scrollY;
onFrame.push(() => {
  const y = scrollY;
  top.classList.toggle('solid', y > innerHeight * 0.85);
  if (y > innerHeight && y > lastY + 6) top.classList.add('hide');
  else if (y < lastY - 6 || y < innerHeight) top.classList.remove('hide');
  lastY = y;
});

/* ---------- the lift panel: the display rides from floor to floor ---------- */
const floors = [...document.querySelectorAll('main > section[data-floor]')];
const ORDER = floors.map((s) => s.dataset.floor);
const cop = $('cop'), copNo = $('copNo'), copArw = $('copArw'), copName = $('copName'), copToggle = $('copToggle');
const btns = [...cop.querySelectorAll('.cop-btns a')];
let shown = 0, target = 0, riding = false;
async function rideTo(i) {
  target = i; if (riding) return; riding = true;
  while (shown !== target) {
    copArw.className = 'arw ' + (target > shown ? 'up' : 'down');
    await wait(110);
    shown += target > shown ? 1 : -1;
    copNo.textContent = ORDER[shown];
  }
  copArw.className = 'arw';
  copName.textContent = floors[shown].dataset.name;
  btns.forEach((b) => b.classList.toggle('on', b.dataset.to === floors[shown].id));
  riding = false;
}
onFrame.push(() => {
  let on = 0;
  floors.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * 0.45) on = i; });
  if (on !== target) rideTo(on);
});
// pressing a floor button lights it until the page arrives
btns.forEach((b) => b.addEventListener('click', () => {
  btns.forEach((x) => x.classList.remove('call')); b.classList.add('call');
  setTimeout(() => b.classList.remove('call'), 1400);
  cop.classList.remove('open'); copToggle.setAttribute('aria-expanded', 'false');
}));
copToggle.addEventListener('click', () => { const o = !cop.classList.contains('open'); cop.classList.toggle('open', o); copToggle.setAttribute('aria-expanded', o); });
document.addEventListener('click', (e) => { if (cop.classList.contains('open') && !cop.contains(e.target)) { cop.classList.remove('open'); copToggle.setAttribute('aria-expanded', 'false'); } });

/* ---------- numbers count up once ---------- */
const countIo = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return; countIo.unobserve(e.target);
  const el = e.target, to = Number(el.dataset.count); if (calm) return;
  const t0 = performance.now() + 1700;
  const step = (t) => { const k = clamp((t - t0) / 1600); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
  el.textContent = '0'; requestAnimationFrame(step);
}));
document.querySelectorAll('[data-count]').forEach((el) => countIo.observe(el));

/* ---------- G · lobby: the panel counts down to G, the landing doors open on one of our lifts ---------- */
const lobby = $('lobby'), hv = $('heroVid'), hi = $('heroImg'), callBtn = $('callBtn'), callCap = $('callCap');
const STOPS = [
  { v: VIDEOS.goldHall, cap: 'Gold landing doors in a stone lobby' },
  { v: VIDEOS.goldCabin, cap: 'Champagne-gold cabin' },
  { p: 26, cap: 'Gold cabin under a lattice dome ceiling' },
  { v: VIDEOS.capsule, cap: 'Glass capsule lift' },
  { p: 0, cap: 'Etched back wall and inlaid stone floor' },
  { v: VIDEOS.glassHome, cap: 'Glass home lift' },
  { p: 24, cap: 'Etched gold doors with backlit panels' },
];
let at = 0, busy = false;
const big = () => (phone() ? [720, 1280] : [1600, 1000]);
function load(stop) {
  return new Promise((res) => {
    let t = 0; const done = () => { clearTimeout(t); res(); }; t = setTimeout(done, 4000);
    callCap.textContent = stop.cap;
    const [w, h] = big();
    if (stop.v && !calm) {
      hi.hidden = true; hv.hidden = false;
      hv.poster = poster(stop.v, w, h);
      hv.oncanplay = () => { hv.play().catch(() => {}); done(); };
      hv.onerror = () => { hv.hidden = true; hi.hidden = false; hi.onload = hi.onerror = done; hi.src = poster(stop.v, w, h); };
      hv.src = vid(stop.v, phone() ? 720 : 1280); hv.load();
    } else {
      hv.pause(); hv.hidden = true; hi.hidden = false;
      hi.onload = hi.onerror = done;
      hi.src = stop.v ? poster(stop.v, w, h) : img(P(stop.p).p, w, h);
    }
  });
}
(async () => {
  // the display starts on the top floor and rides down to G while the first lift loads
  copNo.textContent = '7';
  const count = (async () => { for (let f = 6; f >= 0; f--) { copArw.className = 'arw down'; await wait(130); copNo.textContent = f ? String(f) : 'G'; } copArw.className = 'arw'; })();
  await Promise.all([load(STOPS[0]), count]);
  lobby.classList.add('open', 'ready');
})();
callBtn.addEventListener('click', async () => {
  if (busy) return; busy = true; callBtn.classList.add('on');
  lobby.classList.remove('open'); await wait(1150);
  at = (at + 1) % STOPS.length;
  await load(STOPS[at]); await wait(150);
  lobby.classList.add('open'); callBtn.classList.remove('on'); busy = false;
});
new IntersectionObserver(([e]) => { if (!hv.hidden) { if (e.isIntersecting) hv.play().catch(() => {}); else hv.pause(); } }).observe(lobby);

/* ---------- 1 · cabins: scroll down, walk sideways past our work ---------- */
const CHAPTERS = [
  ['Ceilings', 'Backlit, carved, domed — the part everyone looks up at.', [[7, 'tall'], [26, ''], [22, 'low'], [8, 'wide']]],
  ['Doors', 'The first thing seen on every floor.', [[3, 'tall'], [24, ''], [17, 'low'], [19, '']]],
  ['Floors', 'Stone cut and inlaid for each cabin.', [[1, 'wide'], [5, 'low']]],
  ['Cabins', 'Gold, mirror, steel, wood — finished to suit the building.', [[23, 'tall'], [0, ''], [2, 'low'], [27, 'wide'], [15, '']]],
];
// the office's own photos join each chapter: doors with doors, cabins with cabins, panels with panels
const CH_SYS = { Doors: (x) => x.cat === 'doors', Cabins: (x) => ['cabins', 'projects', 'finishes', 'home'].includes(x.cat), Panels: (x) => x.cat === 'panels' };
const SHAPES = ['tall', '', 'low', 'wide', ''];
const track = $('hsTrack'), hs = $('hs'), hsBar = $('hsBar');
function buildCabins() {
  const chapters = [...CHAPTERS, ['Panels', 'Touch, push and fingerprint — the part every rider uses.', []]].map(([t, d, ps]) => {
    const own = [];
    if (CH_SYS[t]) for (let i = 0; i < (t === 'Cabins' ? 4 : 3); i++) { const p = pickSys(CH_SYS[t]); if (p) own.push([p, SHAPES[i % SHAPES.length]]); }
    const ours = (t === 'Panels' ? [[15, '']] : ps).map(([i, k]) => [cloud(i), k]);
    return [t, d, [...own, ...ours].slice(0, t === 'Cabins' ? 7 : 5)];
  }).filter(([t, , list]) => t !== 'Panels' || list.length);
  if (chapters.find(([t]) => t === 'Cabins') && chapters.find(([t]) => t === 'Panels')) chapters.find(([t]) => t === 'Cabins')[2] = chapters.find(([t]) => t === 'Cabins')[2].filter(([it]) => it.cl !== 15);
  track.querySelectorAll('.hs-ch, .hs-p').forEach((n) => n.remove());
  track.insertAdjacentHTML('beforeend', chapters.map(([t, d, list]) => `<div class="hs-ch"><h3>${esc(t)}</h3><p>${esc(d)}</p></div>` +
    list.map(([it, k]) => { const cap = it.alt || 'From our sites' + (it.code ? ', ' + it.code : ''); return `<figure class="hs-p ${k}"><img loading="lazy" src="${srcOf(it, k === 'wide' ? 900 : 640, k === 'wide' ? 720 : 800)}" alt="${esc(cap)}"${it.sys ? ` data-for="${it.id}" data-small` : ''} /><figcaption>${esc(cap)}</figcaption></figure>`; }).join('')).join(''));
  track.querySelectorAll('img').forEach((im) => { im.addEventListener('load', sizeHs, { once: true }); if (im.dataset.for) sharpIo.observe(im); });
  sizeHs();
}
let hsOn = false;
const sizeHs = () => {
  hsOn = !calm && !phone();
  hs.style.height = hsOn ? `${track.scrollWidth - innerWidth + innerHeight}px` : '';
};
onResize.push(sizeHs); sizeHs();
onFrame.push(() => {
  if (!hsOn) return;
  const r = hs.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
  const k = clamp(-r.top / (r.height - innerHeight));
  track.style.transform = `translate3d(${(-k * (track.scrollWidth - innerWidth)).toFixed(1)}px,0,0)`;
  hsBar.style.transform = `scaleX(${k.toFixed(4)})`;
});

/* ---------- 2 · journey: the photo and the display follow the milestone you are reading ---------- */
const jr = [...document.querySelectorAll('#jrList li')], jrA = $('jrA'), jrB = $('jrB'), jrYear = $('jrYear');
let jrFront = jrA, jrCur = -1;
jr.forEach((li) => li.insertAdjacentHTML('afterbegin', `<img loading="lazy" src="${img(P(Number(li.dataset.img)).p, 900, 675)}" alt="" />`));
jrA.classList.add('off'); jrB.classList.add('off');
onFrame.push(() => {
  const sec = $('journey').getBoundingClientRect(); if (sec.bottom < 0 || sec.top > innerHeight) return;
  let on = 0; jr.forEach((li, i) => { if (li.getBoundingClientRect().top < innerHeight * 0.55) on = i; });
  jr.forEach((li, i) => li.classList.toggle('on', i === on));
  if (on === jrCur) return; jrCur = on;
  jrYear.textContent = jr[on].dataset.year;
  const back = jrFront === jrA ? jrB : jrA;
  back.src = img(P(Number(jr[on].dataset.img)).p, 900, 1100);
  back.classList.remove('off'); jrFront.classList.add('off'); jrFront = back;
});

/* ---------- 3 · build your lift ---------- */
const TYPES = {
  passenger: { name: 'Passenger lift', caps: [4, 6, 8, 10, 13, 15, 20], unit: 'persons', def: 8, max: 20, speed: '1.0 m/s' },
  home: { name: 'Home lift', caps: [3, 4, 5, 6], unit: 'persons', def: 4, max: 6, speed: '0.5 m/s' },
  hospital: { name: 'Hospital lift', caps: [13, 15, 20, 26], unit: 'persons', def: 15, max: 12, speed: '1.0 m/s' },
  capsule: { name: 'Capsule / glass lift', caps: [6, 8, 10, 13], unit: 'persons', def: 8, max: 12, speed: '1.0 m/s' },
  goods: { name: 'Goods lift', caps: [500, 1000, 1500, 2000, 3000], unit: 'kg', def: 1000, max: 10, speed: '0.5 m/s' },
  car: { name: 'Car lift', caps: [2500, 3000, 4000], unit: 'kg', def: 3000, max: 6, speed: '0.3 m/s' },
};
const DOORS = { centre: 'Auto centre opening', tele: 'Auto telescopic', glass: 'Glass auto door', swing: 'Manual swing' };
const FIN = { steel: 'Steel hairline', gold: 'Champagne gold', rose: 'Rose gold and bronze', black: 'Black mirror', glass: 'Panoramic glass' };
const FIN_PIC = { steel: 25, gold: 23, rose: 17, black: 2, glass: 4 };
const TYPE_PIC = { hospital: 16, home: 13, goods: 6, capsule: 20 };
// the office's own photo for this lift, when the gallery has one: by type, else by finish
const SYS_TYPE = { home: 'home', hospital: 'hospital', capsule: 'capsule', goods: 'goods', car: 'goods' };
const SYS_FIN = { steel: 'steel', gold: 'gold', rose: 'rosegold' };
const cfgPick = {};
function cfgPhoto(t, f) {
  const key = t + '|' + f; if (key in cfgPick) return cfgPick[key];
  const byType = SYS_TYPE[t] && SYS.find((x) => x.cat === SYS_TYPE[t] && (!SYS_FIN[f] || !x.finish || x.finish === SYS_FIN[f]));
  const byFin = !byType && (t === 'passenger' || t === 'car' || !TYPE_PIC[t]) && SYS_FIN[f] && SYS.find((x) => x.finish === SYS_FIN[f] && ['cabins', 'projects', 'finishes'].includes(x.cat));
  return (cfgPick[key] = byType || byFin || null);
}
const cf = $('configForm'), pv = $('pvShaft'), pvA = $('pvImgA'), pvB = $('pvImgB'), range = $('floors');
let capV = 8, openT = null, pvFront = pvA, pvSrc = '';
pvB.style.opacity = 0;
const val = (n) => cf.querySelector(`input[name="${n}"]:checked`)?.value;
function capKeys(t) {
  const T = TYPES[t]; if (!T.caps.includes(capV)) capV = T.def;
  $('capLegend').textContent = T.unit === 'kg' ? 'Load' : 'Persons';
  $('cCap').innerHTML = T.caps.map((c) => `<label><input type="radio" name="cap" value="${c}" ${c === capV ? 'checked' : ''} /><span>${c} ${T.unit === 'kg' ? 'kg' : 'persons'}</span></label>`).join('');
  range.max = T.max; if (Number(range.value) > T.max) range.value = T.max;
  if (t === 'capsule') cf.querySelector('input[name="finish"][value="glass"]').checked = true;
  if ((t === 'goods' || t === 'car') && val('door') === 'glass') cf.querySelector('input[name="door"][value="centre"]').checked = true;
}
function setPv(src) {
  if (src === pvSrc) return; pvSrc = src;
  const back = pvFront === pvA ? pvB : pvA;
  back.onload = () => { back.style.opacity = 1; pvFront.style.opacity = 0; pvFront = back; };
  back.src = src;
}
function render(animate) {
  const t = val('type'), T = TYPES[t], d = val('door'), f = val('finish'), fl = Number(range.value), drive = val('drive');
  range.style.setProperty('--p', `${((fl - 1) / Math.max(1, T.max - 1)) * 100}%`);
  $('floorsOut').textContent = 'G+' + fl; $('pvInd').textContent = 'G+' + fl; $('pvName').textContent = T.name;
  pv.dataset.door = d;
  const pi = (t === 'passenger' || t === 'car') ? FIN_PIC[f] : (f === 'glass' ? FIN_PIC.glass : TYPE_PIC[t] ?? FIN_PIC[f]);
  const own = cfgPhoto(t, f);
  const swap = () => {
    if (own) { setPv(own.src); fullOf(db, own).then((u) => { if (pvSrc === own.src || pvSrc === u) { pvSrc = ''; setPv(u); } }); $('pvTag').textContent = 'Shown: ' + (own.alt ? own.alt.charAt(0).toLowerCase() + own.alt.slice(1) + ', ' : '') + 'one of our lifts'; return; }
    setPv(img(P(pi).p, 800, 1000)); $('pvTag').textContent = 'Shown: ' + P(pi).alt.charAt(0).toLowerCase() + P(pi).alt.slice(1) + ', one of ours';
  };
  const kg = T.unit === 'kg' ? capV : Math.round(capV * 68);
  $('pvSpec').innerHTML = [
    ['Capacity', T.unit === 'kg' ? capV + ' kg' : `${capV} persons, ${kg} kg`], ['Floors', `G+${fl}, ${fl + 1} stops`],
    ['Drive', drive], ['Speed', T.speed], ['Doors', DOORS[d]], ['Finish', FIN[f]],
  ].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
  if (animate && !calm) { pv.classList.remove('open'); clearTimeout(openT); openT = setTimeout(() => { swap(); setTimeout(() => pv.classList.add('open'), 250); }, 1000); }
  else swap();
}
cf.addEventListener('change', (e) => { if (e.target.name === 'type') capKeys(e.target.value); if (e.target.name === 'cap') capV = Number(e.target.value); render(true); });
range.addEventListener('input', () => render(false));
capKeys('passenger'); render(false);
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); setTimeout(() => pv.classList.add('open'), 400); } }, { threshold: 0.5 }).observe(pv);
if (calm) pv.classList.add('open');
$('useConfig').addEventListener('click', () => {
  const t = val('type'), T = TYPES[t], ef = $('enquiryForm'); if (!ef) return;
  const map = { passenger: 'Passenger lift', home: 'Home lift', hospital: 'Hospital / stretcher lift', capsule: 'Capsule / glass lift', goods: 'Goods lift', car: 'Car lift' };
  ef.liftType.value = map[t]; ef.floors.value = 'G+' + range.value;
  ef.message.value = `${T.name}: ${T.unit === 'kg' ? capV + ' kg' : capV + ' persons'}, ${val('drive')}, ${DOORS[val('door')]}, ${FIN[val('finish')]} finish.`;
  setTimeout(() => ef.name.focus({ preventScroll: true }), 900);
});

/* ---------- 4 · clients: the lobby directory ---------- */
const I = (p) => `<svg viewBox="0 0 48 48" aria-hidden="true">${p}</svg>`;
const SECTORS = [
  { k: 'hospitals', n: 'Hospitals and clinics', pic: 16, d: 'Stretcher and bed lifts with deep cabins, soft start and stop, and battery rescue to the nearest floor.', i: I('<rect x="8" y="10" width="32" height="30" rx="2"/><path d="M24 17v12M18 23h12M8 40h32"/>') },
  { k: 'hotels', n: 'Hotels and hospitality', pic: 26, d: 'Quiet designer cabins for guests, and sturdy service lifts for housekeeping and kitchens.', i: I('<path d="M6 36h36M10 36V22h28v14M10 26h28"/><path d="M14 22v-4a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v4"/>') },
  { k: 'showrooms', n: 'Showrooms and jewellers', pic: 28, d: 'Glass capsules and gold or rose-gold cabins that belong to the showroom, not just serve it.', i: I('<path d="M12 18l6-8h12l6 8-12 20z"/><path d="M12 18h24M18 10l6 8 6-8M24 18v20"/>') },
  { k: 'factories', n: 'Factories and warehouses', pic: 6, d: 'Goods lifts and platforms from 500 kg to several tonnes, built for trolleys, pallets and machinery.', i: I('<path d="M6 40V20l10 6v-6l10 6v-6l10 6V8h6v32z"/><path d="M14 34h4M24 34h4M34 34h4"/>') },
  { k: 'homes', n: 'Homes and villas', pic: 13, d: 'Compact home lifts that fit small shafts and low pits, with a ride quiet enough for a bedroom floor.', i: I('<path d="M8 22L24 9l16 13"/><path d="M12 19v20h24V19"/><path d="M21 39V28h6v11"/>') },
  { k: 'apartments', n: 'Apartments and societies', pic: 21, d: 'Passenger lifts for heavy daily use, with AMC so the building is never left without a lift.', i: I('<rect x="10" y="6" width="28" height="36" rx="1"/><path d="M16 12h4M28 12h4M16 19h4M28 19h4M16 26h4M28 26h4M21 42v-8h6v8"/>') },
  { k: 'offices', n: 'Offices and commercial', pic: 2, d: 'Fast, reliable passenger lifts for office towers, banks and commercial complexes.', i: I('<rect x="12" y="8" width="24" height="34"/><path d="M18 14h12M18 20h12M18 26h12M18 32h12M6 42h36"/>') },
  { k: 'public', n: 'Malls, schools and public places', pic: 4, d: 'Panoramic and passenger lifts for malls, schools, temples and buildings open to all.', i: I('<path d="M6 40h36M10 40V18M38 40V18M24 6l18 10H6z"/><path d="M17 40V22M24 40V22M31 40V22"/>') },
];
let sectorClients = {};
// the office's own photo for each kind of building, when the gallery has one
const SEC_SYS = { hospitals: (x) => x.cat === 'hospital', homes: (x) => x.cat === 'home', factories: (x) => x.cat === 'goods', showrooms: (x) => x.cat === 'capsule' || x.finish === 'gold' || x.finish === 'rosegold',
  public: (x) => x.cat === 'capsule', hotels: (x) => x.cat === 'cabins' && x.finish === 'gold', apartments: (x) => x.cat === 'projects', offices: (x) => x.cat === 'projects' || (x.cat === 'cabins' && x.finish === 'steel') };
const secPic = {};
const picOf = (s) => secPic[s.k] || cloud(s.pic);
const dirList = $('dirList'), dirA = $('dirA'), dirB = $('dirB'), dirCap = $('dirCap');
let dirFront = dirA, dirCur = '';
dirB.classList.add('off');
function showSector(k) {
  if (k === dirCur) return; dirCur = k;
  const s = SECTORS.find((x) => x.k === k);
  const back = dirFront === dirA ? dirB : dirA;
  const it = picOf(s);
  put(back, it, 800, 1000, true);
  back.classList.remove('off'); dirFront.classList.add('off'); dirFront = back;
  dirCap.textContent = it.alt || s.n;
}
function drawDir() {
  const open = dirList.querySelector('.dir-row.open')?.dataset.k;
  dirList.innerHTML = SECTORS.map((s) => {
    const list = sectorClients[s.k] || [];
    return `<li class="dir-row" data-k="${s.k}"><button type="button" class="dir-btn" aria-expanded="false" aria-controls="dm-${s.k}">${s.i}<h3>${esc(s.n)}</h3>${list.length ? `<span class="n">${list.length} clients</span>` : '<span class="n plus" aria-hidden="true">+</span>'}</button>
      <div class="dir-more" id="dm-${s.k}"><div><img loading="lazy" src="${srcOf(picOf(s), 900, 560)}" alt="" /><p>${esc(s.d)}</p>${list.length
        ? `<ul>${list.map((c) => { const [name, city] = String(c).split('|').map((x) => x.trim()); return `<li>${esc(name)}${city ? `<span>${esc(city)}</span>` : ''}</li>`; }).join('')}</ul>`
        : '<a class="btn" href="#contact">Ask about a lift for your building</a>'}</div></div></li>`;
  }).join('');
  if (open) toggleRow(dirList.querySelector(`.dir-row[data-k="${open}"]`), true);
}
function toggleRow(row, force) {
  const o = force ?? !row.classList.contains('open');
  dirList.querySelectorAll('.dir-row').forEach((r) => { r.classList.remove('open'); r.querySelector('.dir-btn').setAttribute('aria-expanded', 'false'); });
  if (o) { row.classList.add('open'); row.querySelector('.dir-btn').setAttribute('aria-expanded', 'true'); }
}
dirList.addEventListener('click', (e) => { const b = e.target.closest('.dir-btn'); if (b) { toggleRow(b.parentElement); showSector(b.parentElement.dataset.k); } });
const hoverRow = (e) => { const r = e.target.closest('.dir-row'); if (!r) return; dirList.querySelectorAll('.dir-row').forEach((x) => x.classList.toggle('on', x === r)); showSector(r.dataset.k); };
dirList.addEventListener('mouseover', hoverRow);
dirList.addEventListener('focusin', hoverRow);
drawDir(); dirCur = ''; showSector(SECTORS[0].k);
getDoc(doc(db, 'galleryConfig', 'site')).then((d) => { const x = d.data(); if (x?.sectors) { sectorClients = x.sectors; drawDir(); } }).catch(() => {});

/* ---------- 5 · our work: clips, filters, photos, viewer ---------- */
const CLIPS = [[VIDEOS.goldCabin, 'Gold cabin'], [VIDEOS.capsule, 'Glass capsule'], [VIDEOS.doors, 'Landing doors'], [VIDEOS.button, 'Touch panel'], [VIDEOS.glassHome, 'Glass home lift'], [VIDEOS.scissor, 'Goods platform']];
$('vids').innerHTML = CLIPS.map(([v, c]) => `<figure><video muted playsinline loop preload="none" poster="${poster(v, 480, 852)}" data-src="${vid(v, 540)}" aria-label="${esc(c)}"></video><figcaption>${esc(c)}</figcaption></figure>`).join('');
const vidIo = new IntersectionObserver((es) => es.forEach((e) => {
  const v = e.target;
  if (e.isIntersecting) { if (!v.getAttribute('src')) v.src = v.dataset.src; if (!calm) v.play().catch(() => {}); } else v.pause();
}), { threshold: 0.4 });
document.querySelectorAll('#vids video').forEach((v) => vidIo.observe(v));

const TAGS = [['all', 'All'], ['cabin', 'Cabins'], ['ceiling', 'Ceilings'], ['door', 'Doors'], ['glass', 'Glass lifts'], ['floor', 'Floors'], ['panel', 'Panels'], ['special', 'Special lifts']];
const RATIO = [1.25, 1, 1.4, 0.8, 1.2, 1.5];
const ours = () => PHOTOS.map((p, i) => ({ src: img(p.p, 640, Math.round(RATIO[i % RATIO.length] * 640)), big: imgBig(p.p), alt: p.alt, tag: p.tag }));
let work = ours();
const mas = $('masonry');
const drawWork = () => {
  mas.innerHTML = work.map((w, i) => { const cap = w.alt || 'From our sites' + (w.code ? ', ' + w.code : ''); return `<a href="${w.sys ? '#work' : w.big}" data-i="${i}" data-tag="${w.tag}"><img loading="lazy" src="${w.src}" alt="${esc(cap)}"${w.sys ? ` data-for="${w.id}" data-small` : ''}${w.w && w.h ? ` width="${w.w}" height="${w.h}"` : ''} /><span>${esc(cap)}</span></a>`; }).join('');
  const k = $('workFilter').querySelector('input:checked')?.value || 'all';
  if (k !== 'all') mas.querySelectorAll('a').forEach((a) => a.classList.toggle('gone', a.dataset.tag !== k));
};
$('workFilter').innerHTML = TAGS.map(([k, n], i) => `<label><input type="radio" name="wf" value="${k}" ${i === 0 ? 'checked' : ''} /><span>${n}</span></label>`).join('');
$('workFilter').addEventListener('change', (e) => {
  const k = e.target.value;
  mas.querySelectorAll('a').forEach((a, i) => { const show = k === 'all' || a.dataset.tag === k; a.classList.toggle('gone', !show); a.classList.remove('pop'); if (show && !calm) { void a.offsetWidth; a.style.animationDelay = `${Math.min(i, 12) * 30}ms`; a.classList.add('pop'); } });
});
drawWork();
// everything waits for the office's photos (or 5 seconds), then fills in once
ready.then(() => {
  buildCabins();
  SECTORS.forEach((x) => { const p = SEC_SYS[x.k] && pickSys(SEC_SYS[x.k]); if (p) secPic[x.k] = p; });
  drawDir(); dirCur = ''; showSector(dirList.querySelector('.dir-row.on')?.dataset.k || SECTORS[0].k);
  if (SYS.length) { work = [...SYS, ...ours()]; drawWork(); }
  Object.keys(cfgPick).forEach((k) => delete cfgPick[k]);
  render(false);
});
const lb = $('lightbox'), lbImg = $('lbImg'), lbCap = $('lbCap'); let lbI = 0, lbBack = null;
const visible = () => [...mas.querySelectorAll('a:not(.gone)')].map((a) => Number(a.dataset.i));
const lbShow = (i) => {
  lbI = i; const w = work[i]; const cap = w.alt || 'From our sites' + (w.code ? ', ' + w.code : '');
  lbImg.style.animation = 'none'; void lbImg.offsetWidth; lbImg.style.animation = '';
  lbImg.src = w.sys ? w.src : w.big; lbImg.alt = cap; lbCap.textContent = cap;
  if (w.sys) fullOf(db, w).then((u) => { if (lbI === i) lbImg.src = u; });
};
const lbStep = (d) => { const v = visible(); const k = v.indexOf(lbI); lbShow(v[(k + d + v.length) % v.length]); };
mas.addEventListener('click', (e) => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); lbBack = a; lb.hidden = false; document.body.style.overflow = 'hidden'; lbShow(Number(a.dataset.i)); $('lbClose').focus(); });
const lbClose = () => { lb.hidden = true; document.body.style.overflow = ''; lbBack?.focus(); };
$('lbClose').onclick = lbClose; $('lbPrev').onclick = () => lbStep(-1); $('lbNext').onclick = () => lbStep(1);
lb.addEventListener('click', (e) => { if (e.target === lb) lbClose(); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && cop.classList.contains('open')) { cop.classList.remove('open'); copToggle.setAttribute('aria-expanded', 'false'); copToggle.focus(); }
  if (lb.hidden) return;
  if (e.key === 'Escape') lbClose(); if (e.key === 'ArrowLeft') lbStep(-1); if (e.key === 'ArrowRight') lbStep(1);
  if (e.key === 'Tab') { const f = [$('lbClose'), $('lbPrev'), $('lbNext')]; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[2].focus(); } else if (!e.shiftKey && i === 2) { e.preventDefault(); f[0].focus(); } }
});
let tx = 0;
lb.addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; }, { passive: true });
lb.addEventListener('touchend', (e) => { const d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 50) lbStep(d < 0 ? 1 : -1); });

/* ---------- 6 · service: the steps light up in order ---------- */
const steps = $('steps'), stepLis = [...steps.children];
onFrame.push(() => {
  const r = steps.getBoundingClientRect(); if (r.bottom < -200 || r.top > innerHeight) return;
  const k = calm ? 1 : clamp((innerHeight * 0.75 - r.top) / (r.height + innerHeight * 0.25));
  steps.style.setProperty('--fill', k.toFixed(3));
  stepLis.forEach((li, i) => li.classList.toggle('lit', k >= i / (stepLis.length - 1) - 0.02));
});

// the WhatsApp number the office keeps in the gallery settings
getDoc(doc(db, 'galleryConfig', 'main')).then((d) => {
  const n = String(d.data()?.whatsapp || '').replace(/\D/g, '');
  if (n.length >= 10) document.querySelectorAll('.js-wa').forEach((a) => { a.href = 'https://wa.me/' + (n.length === 10 ? '91' + n : n) + '?text=' + encodeURIComponent('Hello Dee Cee Elevators, I would like to know about a lift.'); });
}).catch(() => {});
frame();

/* ---------- forms ---------- */
document.querySelectorAll('a[data-type]').forEach((a) => a.addEventListener('click', () => { $('enquiryForm').liftType.value = a.dataset.type; }));
const phoneOk = (v) => /^(\+?91[ -]?)?[6-9]\d{9}$/.test(v.replace(/[\s-]/g, ''));
function wire(form) {
  const msg = form.querySelector('.msg');
  const fail = (el, text) => { el?.setAttribute('aria-invalid', 'true'); el?.focus(); msg.className = 'msg err'; msg.textContent = text; };
  form.addEventListener('input', (e) => e.target.removeAttribute('aria-invalid'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form).entries());
    if (f.website) return; // only bots fill this
    const kind = f.kind;
    if (kind === 'problem' && (f.message || '').trim().length < 3) return fail(form.message, 'Write what is wrong with the lift.');
    if ((f.name || '').trim().length < 2) return fail(form.name, 'Write your name.');
    if (!phoneOk(f.phone || '')) return fail(form.phone, 'Write a 10-digit mobile number so we can call you back.');
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) return fail(form.email, 'Check the email address, or leave it empty.');
    let last = 0; try { last = Number(localStorage.getItem('dc_sent_' + kind)) || 0; } catch { /* ignore */ }
    if (Date.now() - last < 60000) { msg.className = 'msg err'; msg.textContent = 'We already have your message. For anything urgent, call +91 98372 21980.'; return; }
    const data = { kind, name: f.name.trim().slice(0, 80), phone: f.phone.trim().slice(0, 16), status: 'New', at: serverTimestamp(), page: 'website' };
    for (const [k, n] of [['email', 120], ['company', 120], ['city', 60], ['liftType', 60], ['floors', 20], ['message', 1500], ['liftCode', 30]]) if ((f[k] || '').trim()) data[k] = f[k].trim().slice(0, n);
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true; msg.className = 'msg'; msg.textContent = 'Sending…';
    try {
      await addDoc(collection(db, 'webRequests'), data);
      try { localStorage.setItem('dc_sent_' + kind, String(Date.now())); } catch { /* ignore */ }
      const done = document.createElement('div'); done.className = 'sent'; done.setAttribute('role', 'status'); done.tabIndex = -1;
      done.innerHTML = kind === 'problem'
        ? `<h3>Sent to the service team</h3><p>We will call you on ${esc(data.phone)}. If someone is stuck in the lift, call <a href="tel:+919837221980">+91 98372 21980</a> now.</p>`
        : `<h3>Thank you, ${esc(data.name.split(' ')[0])}</h3><p>We will call you on ${esc(data.phone)} within one working day to fix a time for the free site survey.</p>`;
      form.replaceWith(done); done.focus();
    } catch {
      btn.disabled = false; msg.className = 'msg err';
      msg.innerHTML = 'Could not send just now. Please call <a href="tel:+919837221980">+91 98372 21980</a> or message us on WhatsApp.';
    }
  });
}
wire($('enquiryForm'));
wire($('problemForm'));
