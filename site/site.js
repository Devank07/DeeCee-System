// Company website. Real photos and videos come from the company's Cloudinary (media.js); photos the office
// pins in the client gallery in the system are added to "Our work". Forms land in the Company OS
// (collection webRequests, see firestore.rules). Client names per sector: galleryConfig/site (Settings → Website).
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, doc, getDoc, getDocs, query, where, limit, addDoc, serverTimestamp } from 'firebase/firestore/lite';
import { firebaseConfig } from '../src/firebaseConfig';
import { PHOTOS, P, VIDEOS, img, vid, poster } from './media';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 760px)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, calm ? 0 : ms));
const db = getFirestore(initializeApp(firebaseConfig));
$('yr').textContent = new Date().getFullYear();

/* ---------- one scroll loop for everything that follows the scroll ---------- */
const onFrame = [];
let ticking = false;
const frame = () => { ticking = false; onFrame.forEach((f) => f()); };
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
addEventListener('resize', frame);

/* ---------- top bar: solid after the hero, hides while scrolling down, back when scrolling up ---------- */
const top = $('top'), waBtn = document.querySelector('.wa-float'), nav = $('nav'), menuBtn = $('menuBtn');
let lastY = scrollY;
onFrame.push(() => {
  const y = scrollY;
  top.classList.toggle('solid', y > innerHeight * 0.8 || nav.classList.contains('open'));
  if (y > innerHeight && y > lastY + 4 && !nav.classList.contains('open')) top.classList.add('hide');
  if (y < lastY - 4 || y < innerHeight) top.classList.remove('hide');
  lastY = y;
  waBtn.classList.toggle('show', y > innerHeight * 0.5);
});
menuBtn.addEventListener('click', () => { const o = !nav.classList.contains('open'); nav.classList.toggle('open', o); menuBtn.setAttribute('aria-expanded', o); top.classList.toggle('solid', o || scrollY > innerHeight * 0.8); });
nav.addEventListener('click', (e) => { if (e.target.closest('a')) { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); } });
const navIo = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) nav.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id)); }), { rootMargin: '-45% 0px -50% 0px' });
['craft', 'journey', 'design', 'sectors', 'work', 'service', 'offices'].forEach((id) => $(id) && navIo.observe($(id)));

/* ---------- door reveal: photos open from the centre when they come into view ---------- */
const revealIo = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); revealIo.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
const reveal = (el) => { if (calm) return; el.classList.add('reveal'); revealIo.observe(el); };

/* ---------- numbers count up once ---------- */
const countIo = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return; countIo.unobserve(e.target);
  const el = e.target, to = Number(el.dataset.count); if (calm) return;
  const t0 = performance.now();
  const step = (t) => { const k = Math.min(1, (t - t0) / 1800); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}));
document.querySelectorAll('[data-count]').forEach((el) => countIo.observe(el));

/* ---------- hero ---------- */
const hero = document.querySelector('.hero');
document.querySelectorAll('.hero h1 .ln').forEach((l) => { l.innerHTML = `<span>${l.innerHTML}</span>`; });
$('heroBg').style.backgroundImage = `url(${img(P(23).p, 1200, 800)})`;
requestAnimationFrame(() => requestAnimationFrame(() => hero.classList.add('go')));
onFrame.push(() => { if (scrollY < innerHeight * 1.2 && !calm) $('heroBg').style.transform = `scale(1.08) translateY(${(scrollY * 0.25).toFixed(1)}px)`; });

// the landing door: the display counts down to G, then the doors open on a real lift — the call button rides to the next one
const STOPS = [
  { v: VIDEOS.goldHall, cap: 'Gold landing doors in a stone lobby' },
  { v: VIDEOS.goldCabin, cap: 'Champagne-gold cabin' },
  { p: 27, cap: 'Gold cabin with wooden floor' },
  { v: VIDEOS.capsule, cap: 'Glass capsule lift' },
  { p: 0, cap: 'Etched back wall and inlaid stone floor' },
  { p: 22, cap: 'Carved mandala ceiling' },
  { v: VIDEOS.glassHome, cap: 'Glass home lift' },
  { p: 24, cap: 'Etched gold doors' },
  { p: 13, cap: 'Home lift with panelled walls' },
];
const landing = $('landing'), cabin = $('cabin'), cv = $('cabinVid'), ci = $('cabinImg'), capEl = $('cabinCap');
const indNo = $('indNo'), arrow = $('indArrow'), callBtn = $('callBtn');
let floor = 9, busy = false, at = -1;
const label = (n) => (n === 0 ? 'G' : String(n));
async function ride(to) {
  const dir = to > floor ? 'up' : 'down';
  arrow.className = 'arw ' + dir;
  while (floor !== to) { await wait(240); floor += dir === 'up' ? 1 : -1; indNo.textContent = label(floor); }
  arrow.className = 'arw';
}
function load(stop) {
  return new Promise((res) => {
    let t = 0; const done = () => { clearTimeout(t); res(); }; t = setTimeout(done, 3500);
    capEl.textContent = stop.cap;
    if (stop.v && !calm) {
      ci.hidden = true; cv.hidden = false;
      cv.poster = poster(stop.v, 540, 900);
      cv.oncanplay = () => { cv.play().catch(() => {}); done(); };
      cv.onerror = done;
      cv.src = vid(stop.v, small ? 480 : 720); cv.load();
    } else {
      cv.pause(); cv.hidden = true; ci.hidden = false;
      ci.onload = ci.onerror = done;
      ci.src = stop.v ? poster(stop.v, 540, 900) : img(P(stop.p).p, 540, 900); ci.alt = stop.cap;
    }
  });
}
async function goTo(i, first) {
  busy = true; callBtn.classList.add('on');
  if (!first) { landing.classList.remove('open'); cabin.classList.remove('lit'); await wait(1300); }
  at = i % STOPS.length;
  const target = first ? 0 : ((at * 3) % 9) + 1;
  await Promise.all([ride(target), load(STOPS[at])]);
  await wait(200);
  landing.classList.add('open'); requestAnimationFrame(() => cabin.classList.add('lit'));
  callBtn.classList.remove('on'); busy = false;
}
callBtn.addEventListener('click', () => { if (!busy) goTo(at + 1); });
goTo(0, true);
new IntersectionObserver(([e]) => { if (!cv.hidden) { if (e.isIntersecting) cv.play().catch(() => {}); else cv.pause(); } }).observe(landing);

/* ---------- craft: two strips drifting in opposite directions with the scroll ---------- */
const A = [7, 3, 22, 1, 26, 24, 9, 28, 8], B = [10, 17, 5, 27, 11, 19, 29, 15, 20];
const fig = (i) => `<figure><img loading="lazy" src="${img(P(i).p, 560, 700)}" alt="${esc(P(i).alt)}" /><figcaption>${esc(P(i).alt)}</figcaption></figure>`;
$('stripA').innerHTML = [...A, ...A.slice(0, 3)].map(fig).join('');
$('stripB').innerHTML = [...B, ...B.slice(0, 3)].map(fig).join('');
const craft = $('craft');
const drift = () => {
  const r = craft.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
  const k = (innerHeight - r.top) / (innerHeight + r.height);
  document.querySelectorAll('.strip').forEach((s) => {
    const max = Math.max(0, s.scrollWidth - innerWidth); const d = Number(s.dataset.drift);
    const x = d < 0 ? -k * max * 0.6 : -(1 - k) * max * 0.6;
    s.style.transform = `translateX(${x.toFixed(1)}px)`;
  });
};
if (!calm) onFrame.push(drift);

/* ---------- journey: the cabin rides the shaft; the photo changes with each milestone ---------- */
const jb = document.querySelector('.journey-body'), car = $('shaftCar'), rail = document.querySelector('.shaft-rail'), yearEl = $('shaftYear');
const stones = [...document.querySelectorAll('#milestones li')];
const picA = $('jPicA'), picB = $('jPicB'); let front = picA, cur = -1;
stones.forEach((li) => { li.style.setProperty('--pic', `url(${img(P(Number(li.dataset.img)).p, 900, 560)})`); });
picA.classList.add('off'); picB.classList.add('off');
const showPic = (i) => {
  if (i === cur) return; cur = i;
  const back = front === picA ? picB : picA;
  back.src = img(P(Number(stones[i].dataset.img)).p, 760, 980);
  back.classList.remove('off'); front.classList.add('off'); front = back;
};
onFrame.push(() => {
  const r = jb.getBoundingClientRect();
  const k = Math.min(1, Math.max(0, (innerHeight * 0.45 - r.top) / Math.max(1, r.height - innerHeight * 0.5)));
  if (rail && car) car.style.transform = `translateY(${(k * (rail.clientHeight - car.offsetHeight)).toFixed(1)}px)`;
  let on = 0; stones.forEach((li, i) => { if (li.getBoundingClientRect().top < innerHeight * 0.6) on = i; });
  stones.forEach((li, i) => li.classList.toggle('on', i === on));
  yearEl.textContent = stones[on].dataset.year.replace(/^Before /, 'Pre ');
  if (r.top < innerHeight && r.bottom > 0) showPic(on);
});

/* ---------- build your lift ---------- */
const TYPES = {
  passenger: { name: 'Passenger lift', caps: [4, 6, 8, 10, 13, 15, 20], unit: 'persons', def: 8, max: 20, speed: '1.0 m/s' },
  home: { name: 'Home lift', caps: [3, 4, 5, 6], unit: 'persons', def: 4, max: 6, speed: '0.5 m/s' },
  hospital: { name: 'Hospital lift', caps: [13, 15, 20, 26], unit: 'persons', def: 15, max: 12, speed: '1.0 m/s' },
  capsule: { name: 'Capsule / glass lift', caps: [6, 8, 10, 13], unit: 'persons', def: 8, max: 12, speed: '1.0 m/s' },
  goods: { name: 'Goods lift', caps: [500, 1000, 1500, 2000, 3000], unit: 'kg', def: 1000, max: 10, speed: '0.5 m/s' },
  car: { name: 'Car lift', caps: [2500, 3000, 4000], unit: 'kg', def: 3000, max: 6, speed: '0.3 m/s' },
};
const DOORS = { centre: 'Auto centre opening', tele: 'Auto telescopic', glass: 'Glass auto door', swing: 'Manual swing' };
const FIN = { steel: 'Steel hairline', gold: 'Champagne gold', rose: 'Rose gold & bronze', black: 'Black mirror', glass: 'Panoramic glass' };
const FIN_PIC = { steel: 25, gold: 23, rose: 17, black: 2, glass: 4 };
const TYPE_PIC = { hospital: 16, home: 13, goods: 6, capsule: 20 };
const cf = $('configForm'), pv = $('pvShaft'), pvA = $('pvImgA'), pvB = $('pvImgB');
let capV = 8, openT = null, pvFront = pvA, pvSrc = '';
pvB.style.opacity = 0;
const val = (n) => cf.querySelector(`input[name="${n}"]:checked`)?.value;
function capChips(t) {
  const T = TYPES[t]; if (!T.caps.includes(capV)) capV = T.def;
  $('capLegend').textContent = T.unit === 'kg' ? 'Load' : 'Persons';
  $('cCap').innerHTML = T.caps.map((c) => `<label><input type="radio" name="cap" value="${c}" ${c === capV ? 'checked' : ''} /><span>${c} ${T.unit === 'kg' ? 'kg' : 'persons'}</span></label>`).join('');
  const fl = $('floors'); fl.max = T.max; if (Number(fl.value) > T.max) fl.value = T.max;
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
  const t = val('type'), T = TYPES[t], d = val('door'), f = val('finish'), fl = Number($('floors').value), drive = val('drive');
  $('floorsOut').textContent = 'G+' + fl; $('pvInd').textContent = 'G+' + fl; $('pvName').textContent = T.name;
  pv.dataset.finish = f; pv.dataset.door = d;
  const pi = (t === 'passenger' || t === 'car') ? FIN_PIC[f] : (f === 'glass' ? FIN_PIC.glass : TYPE_PIC[t] ?? FIN_PIC[f]);
  setPv(img(P(pi).p, 720, 900));
  $('pvTag').textContent = P(pi).alt;
  const kg = T.unit === 'kg' ? capV : Math.round(capV * 68);
  $('pvSpec').innerHTML = [
    ['Capacity', T.unit === 'kg' ? capV + ' kg' : `${capV} persons · ${kg} kg`], ['Floors', `G+${fl} · ${fl + 1} stops`],
    ['Drive', drive], ['Speed', T.speed], ['Doors', DOORS[d]], ['Finish', FIN[f]],
  ].map(([k, v]) => `<li><span>${k}</span><b>${esc(v)}</b></li>`).join('');
  if (animate && !calm) { pv.classList.remove('open'); clearTimeout(openT); openT = setTimeout(() => pv.classList.add('open'), 750); }
}
cf.addEventListener('change', (e) => { if (e.target.name === 'type') capChips(e.target.value); if (e.target.name === 'cap') capV = Number(e.target.value); render(true); });
$('floors').addEventListener('input', () => render(false));
capChips('passenger'); render(false);
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); setTimeout(() => pv.classList.add('open'), 450); } }, { threshold: 0.45 }).observe(pv);
$('useConfig').addEventListener('click', () => {
  const t = val('type'), T = TYPES[t], ef = $('enquiryForm'); if (!ef) return;
  const map = { passenger: 'Passenger lift', home: 'Home lift', hospital: 'Hospital / stretcher lift', capsule: 'Capsule / glass lift', goods: 'Goods lift', car: 'Car lift' };
  ef.liftType.value = map[t]; ef.floors.value = 'G+' + $('floors').value;
  ef.message.value = `${T.name}: ${T.unit === 'kg' ? capV + ' kg' : capV + ' persons'}, ${val('drive')}, ${DOORS[val('door')]}, ${FIN[val('finish')]} finish.`;
  setTimeout(() => ef.name.focus({ preventScroll: true }), 800);
});

/* ---------- see them move: clips play while on screen ---------- */
const CLIPS = [[VIDEOS.goldCabin, 'Gold cabin'], [VIDEOS.capsule, 'Glass capsule'], [VIDEOS.button, 'Touch panel'], [VIDEOS.scissor, 'Goods platform']];
$('vids').innerHTML = CLIPS.map(([v, c]) => `<figure><video muted playsinline loop preload="none" poster="${poster(v, 480, 852)}" data-src="${vid(v, small ? 480 : 640)}" aria-label="${esc(c)}"></video><figcaption>${esc(c)}</figcaption></figure>`).join('');
const vidIo = new IntersectionObserver((es) => es.forEach((e) => {
  const v = e.target;
  if (e.isIntersecting) { if (!v.getAttribute('src')) v.src = v.dataset.src; if (!calm) v.play().catch(() => {}); } else v.pause();
}), { threshold: 0.35 });
document.querySelectorAll('#vids video').forEach((v) => vidIo.observe(v));
document.querySelectorAll('#vids figure').forEach(reveal);

/* ---------- clients by sector ---------- */
const I = (p) => `<svg viewBox="0 0 48 48" aria-hidden="true">${p}</svg>`;
const SECTORS = [
  { k: 'hospitals', n: 'Hospitals & clinics', pic: 16, d: 'Stretcher and bed lifts with deep cabins, soft start and stop, and battery rescue to the nearest floor.', i: I('<rect x="8" y="10" width="32" height="30" rx="2"/><path d="M24 17v12M18 23h12M8 40h32"/>') },
  { k: 'hotels', n: 'Hotels & hospitality', pic: 26, d: 'Quiet designer cabins for guests and sturdy service lifts for housekeeping and kitchens.', i: I('<path d="M6 36h36M10 36V22h28v14M10 26h28"/><path d="M14 22v-4a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v4"/>') },
  { k: 'showrooms', n: 'Showrooms & jewellers', pic: 28, d: 'Glass capsules and gold or rose-gold cabins that belong to the showroom, not just serve it.', i: I('<path d="M12 18l6-8h12l6 8-12 20z"/><path d="M12 18h24M18 10l6 8 6-8M24 18v20"/>') },
  { k: 'factories', n: 'Factories & warehouses', pic: 6, d: 'Goods lifts and platforms from 500 kg to several tonnes, built for trolleys, pallets and machinery.', i: I('<path d="M6 40V20l10 6v-6l10 6v-6l10 6V8h6v32z"/><path d="M14 34h4M24 34h4M34 34h4"/>') },
  { k: 'homes', n: 'Homes & villas', pic: 13, d: 'Compact home lifts that fit small shafts and low pits, with a ride quiet enough for a bedroom floor.', i: I('<path d="M8 22L24 9l16 13"/><path d="M12 19v20h24V19"/><path d="M21 39V28h6v11"/>') },
  { k: 'apartments', n: 'Apartments & societies', pic: 21, d: 'Passenger lifts for heavy daily use, with AMC so the building is never left without a lift.', i: I('<rect x="10" y="6" width="28" height="36" rx="1"/><path d="M16 12h4M28 12h4M16 19h4M28 19h4M16 26h4M28 26h4M21 42v-8h6v8"/>') },
  { k: 'offices', n: 'Offices & commercial', pic: 2, d: 'Fast, reliable passenger lifts for office towers, banks and commercial complexes.', i: I('<rect x="12" y="8" width="24" height="34"/><path d="M18 14h12M18 20h12M18 26h12M18 32h12M6 42h36"/>') },
  { k: 'public', n: 'Malls, schools & public places', pic: 4, d: 'Panoramic and passenger lifts for malls, schools, temples and buildings open to all.', i: I('<path d="M6 40h36M10 40V18M38 40V18M24 6l18 10H6z"/><path d="M17 40V22M24 40V22M31 40V22"/>') },
];
let sectorClients = {};
const grid = $('sectorGrid');
function drawSectors() {
  grid.innerHTML = SECTORS.map((s) => {
    const n = (sectorClients[s.k] || []).length;
    return `<button type="button" class="sector" data-k="${s.k}" aria-expanded="false" aria-controls="sd-${s.k}"><span class="bg" style="background-image:url(${img(P(s.pic).p, 600, 720)})"></span>${s.i}<h3>${esc(s.n)}</h3><p>${esc(s.d)}</p><span class="more">${n ? `See ${n} of our clients` : 'What we build'}</span></button>`;
  }).join('');
  grid.querySelectorAll('.sector').forEach(reveal);
}
grid.addEventListener('click', (e) => {
  const b = e.target.closest('.sector'); if (!b) return;
  const was = b.getAttribute('aria-expanded') === 'true';
  grid.querySelectorAll('.sector').forEach((x) => x.setAttribute('aria-expanded', 'false'));
  grid.querySelector('.sector-detail')?.remove();
  if (was) return;
  b.setAttribute('aria-expanded', 'true');
  const s = SECTORS.find((x) => x.k === b.dataset.k); const list = sectorClients[s.k] || [];
  const det = document.createElement('div'); det.className = 'sector-detail'; det.id = 'sd-' + s.k;
  det.innerHTML = `<h4>${esc(s.n)}</h4><p class="lifts">${esc(s.d)}</p>${list.length
    ? `<ul>${list.map((c) => { const [name, city] = String(c).split('|').map((x) => x.trim()); return `<li>${esc(name)}${city ? `<span>${esc(city)}</span>` : ''}</li>`; }).join('')}</ul>`
    : '<a class="btn gold" href="#contact">Ask about a lift for your building</a>'}`;
  const tiles = [...grid.querySelectorAll('.sector')]; const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  const idx = tiles.indexOf(b); tiles[Math.min(tiles.length - 1, Math.floor(idx / cols) * cols + cols - 1)].after(det);
  requestAnimationFrame(() => det.classList.add('open'));
});
drawSectors();
getDoc(doc(db, 'galleryConfig', 'site')).then((d) => { const x = d.data(); if (x?.sectors) { sectorClients = x.sectors; drawSectors(); } }).catch(() => {});

/* ---------- our work: filter, masonry, lightbox ---------- */
const TAGS = [['all', 'All'], ['cabin', 'Cabins'], ['ceiling', 'Ceilings'], ['door', 'Doors'], ['glass', 'Glass lifts'], ['floor', 'Floors'], ['panel', 'Panels'], ['special', 'Special lifts']];
let work = PHOTOS.map((p, i) => ({ src: img(p.p, 640, Math.round([0.8, 1.05, 1.3][i % 3] * 640)), big: img(p.p, 1400, 1750, 'c_limit'), alt: p.alt, tag: p.tag }));
const mas = $('masonry');
const drawWork = () => {
  mas.innerHTML = work.map((w, i) => `<a href="${w.big}" data-i="${i}" data-tag="${w.tag}"><img loading="lazy" src="${w.src}" alt="${esc(w.alt)}" /><span>${esc(w.alt)}</span></a>`).join('');
  mas.querySelectorAll('a').forEach(reveal);
};
$('workFilter').innerHTML = TAGS.map(([k, n], i) => `<label><input type="radio" name="wf" value="${k}" ${i === 0 ? 'checked' : ''} /><span>${n}</span></label>`).join('');
$('workFilter').addEventListener('change', (e) => { const k = e.target.value; mas.querySelectorAll('a').forEach((a) => a.classList.toggle('gone', k !== 'all' && a.dataset.tag !== k)); });
drawWork();
(async () => {
  try {
    const q = await getDocs(query(collection(db, 'gallery'), where('hidden', '==', false), where('pin', '==', true), limit(24)));
    const tagOf = (c) => ({ doors: 'door', cabins: 'cabin', capsule: 'glass', panels: 'panel', finishes: 'cabin' }[c] || 'cabin');
    const extra = q.docs.map((d) => d.data()).filter((p) => p.type !== 'video' && typeof p.thumb === 'string' && p.thumb.startsWith('data:image/'));
    if (extra.length) { work = [...work, ...extra.map((p) => ({ src: p.thumb, big: p.thumb, alt: p.title || 'Installation photo ' + (p.code || ''), tag: tagOf(p.cat) }))]; drawWork(); }
  } catch { /* the system gallery is optional here */ }
})();
const lb = $('lightbox'), lbImg = $('lbImg'), lbCap = $('lbCap'); let lbI = 0, lbBack = null;
const visible = () => [...mas.querySelectorAll('a:not(.gone)')].map((a) => Number(a.dataset.i));
const lbShow = (i) => { lbI = i; const w = work[i]; lbImg.style.animation = 'none'; void lbImg.offsetWidth; lbImg.style.animation = ''; lbImg.src = w.big; lbImg.alt = w.alt; lbCap.textContent = w.alt; };
const lbStep = (d) => { const v = visible(); const k = v.indexOf(lbI); lbShow(v[(k + d + v.length) % v.length]); };
mas.addEventListener('click', (e) => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); lbBack = a; lb.hidden = false; document.body.style.overflow = 'hidden'; lbShow(Number(a.dataset.i)); $('lbClose').focus(); });
const lbClose = () => { lb.hidden = true; document.body.style.overflow = ''; lbBack?.focus(); };
$('lbClose').onclick = lbClose; $('lbPrev').onclick = () => lbStep(-1); $('lbNext').onclick = () => lbStep(1);
lb.addEventListener('click', (e) => { if (e.target === lb) lbClose(); });
addEventListener('keydown', (e) => { if (lb.hidden) return; if (e.key === 'Escape') lbClose(); if (e.key === 'ArrowLeft') lbStep(-1); if (e.key === 'ArrowRight') lbStep(1); });
let tx = 0;
lb.addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; }, { passive: true });
lb.addEventListener('touchend', (e) => { const d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 50) lbStep(d < 0 ? 1 : -1); });

/* ---------- process: the line fills as you scroll ---------- */
const steps = $('steps');
onFrame.push(() => { const r = steps.getBoundingClientRect(); const k = Math.min(1, Math.max(0, (innerHeight * 0.8 - r.top) / (r.height + innerHeight * 0.3))); steps.style.setProperty('--fill', calm ? 1 : k.toFixed(3)); });

$('contactBg').style.backgroundImage = `url(${img(P(3).p, 1400, 900)})`;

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
