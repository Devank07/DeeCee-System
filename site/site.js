// Company website: the working landing door, the journey shaft, the lift configurator, clients by sector,
// live photos from the client gallery, and the two forms (enquiry and lift problem) that land in the
// Company OS — collection webRequests, see firestore.rules. Client names per sector come from
// galleryConfig/site (edited by the Admin in the system: Settings → Website).
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, doc, getDoc, getDocs, query, where, limit, addDoc, serverTimestamp } from 'firebase/firestore/lite';
import { firebaseConfig } from '../src/firebaseConfig';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, calm ? 0 : ms));
const db = getFirestore(initializeApp(firebaseConfig));
$('yr').textContent = new Date().getFullYear();

/* ---------- top bar & menu ---------- */
const top = $('top');
const onScroll = () => {
  top.classList.toggle('solid', scrollY > innerHeight * 0.7);
  document.querySelector('.wa-float').classList.toggle('show', scrollY > innerHeight * 0.5);
};
addEventListener('scroll', onScroll, { passive: true }); onScroll();
const nav = $('nav'), menuBtn = $('menuBtn');
menuBtn.addEventListener('click', () => { const o = !nav.classList.contains('open'); nav.classList.toggle('open', o); menuBtn.setAttribute('aria-expanded', o); if (o) top.classList.add('solid'); });
nav.addEventListener('click', (e) => { if (e.target.closest('a')) { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); } });
const navIo = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) nav.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id)); }), { rootMargin: '-45% 0px -50% 0px' });
['journey', 'design', 'sectors', 'work', 'service', 'offices'].forEach((id) => $(id) && navIo.observe($(id)));

/* ---------- numbers count up once ---------- */
const countIo = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return; countIo.unobserve(e.target);
  const el = e.target, to = Number(el.dataset.count); if (calm) return;
  const t0 = performance.now();
  const step = (t) => { const k = Math.min(1, (t - t0) / 1600); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}));
document.querySelectorAll('[data-count]').forEach((el) => countIo.observe(el));

/* ---------- photos from the client gallery (only what the office made public) ---------- */
const isImg = (s) => typeof s === 'string' && s.startsWith('data:image/');
const pic = (p) => (isImg(p.thumb) ? p.thumb : p.thumbUrl || '');
let photos = [];
let catNames = {};
async function loadPhotos() {
  const ok = (d) => ({ id: d.id, ...d.data() });
  const pinned = (await getDocs(query(collection(db, 'gallery'), where('hidden', '==', false), where('pin', '==', true), limit(40)))).docs.map(ok);
  const list = pinned.filter((p) => p.type !== 'video' && pic(p));
  if (list.length < 16) {
    const more = (await getDocs(query(collection(db, 'gallery'), where('hidden', '==', false), limit(48)))).docs.map(ok);
    more.forEach((p) => { if (p.type !== 'video' && pic(p) && !list.some((x) => x.id === p.id)) list.push(p); });
  }
  return list.sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || (b.at || 0) - (a.at || 0));
}

/* ---------- hero: the landing door ---------- */
const landing = $('landing'), cabin = $('cabin'), img = $('cabinImg'), cap = $('cabinCap'), indNo = $('indNo'), arrow = $('indArrow'), callBtn = $('callBtn');
let floor = 7, busy = false, shown = -1;
const label = (n) => (n === 0 ? 'G' : String(n));
async function ride(to) {
  const dir = to > floor ? 'up' : 'down';
  arrow.className = 'arw ' + dir;
  while (floor !== to) { await wait(260); floor += dir === 'up' ? 1 : -1; indNo.textContent = label(floor); }
  arrow.className = 'arw';
}
function setCabinPhoto(i) {
  const p = photos[i];
  return new Promise((res) => {
    if (!p) { res(); return; }
    img.onload = img.onerror = () => res();
    img.src = pic(p); img.alt = p.title || 'A Dee Cee lift cabin';
    cap.textContent = p.code ? `Photo ${p.code}${p.title ? ' — ' + p.title : ''}` : (p.title || '');
  });
}
async function arrive(next) {
  busy = true; callBtn.classList.add('on');
  landing.classList.remove('open'); cabin.classList.remove('lit');
  await wait(1250);
  shown = photos.length ? next % photos.length : -1;
  await Promise.all([ride(next === 0 ? 0 : (shown % 9) + 1), setCabinPhoto(shown)]);
  await wait(250);
  landing.classList.add('open'); requestAnimationFrame(() => cabin.classList.add('lit'));
  callBtn.classList.remove('on'); busy = false;
}
callBtn.addEventListener('click', () => { if (!busy) arrive(shown + 1); });
// first arrival: the display counts down to G, then the doors open
(async () => {
  try { photos = await loadPhotos(); } catch { photos = []; }
  const first = Math.max(0, photos.findIndex((p) => p.cat === 'cabins' || p.cat === 'projects'));
  if (photos.length) { const [p] = photos.splice(first, 1); photos.unshift(p); }
  busy = true; callBtn.classList.add('on');
  await Promise.all([ride(0), setCabinPhoto(0)]);
  shown = 0; await wait(250);
  landing.classList.add('open'); requestAnimationFrame(() => cabin.classList.add('lit'));
  callBtn.classList.remove('on'); busy = false;
  fillReel();
})();

/* ---------- journey: the cabin follows the scroll through the years ---------- */
const journey = $('journey'), car = $('shaftCar'), rail = document.querySelector('.shaft-rail'), years = $('shaftYear');
const stones = [...document.querySelectorAll('#milestones li')];
function shaftTick() {
  const r = journey.querySelector('.journey-body').getBoundingClientRect();
  const k = Math.min(1, Math.max(0, (innerHeight * 0.5 - r.top) / Math.max(1, r.height - innerHeight * 0.3)));
  const travel = rail.clientHeight - car.offsetHeight;
  car.style.transform = `translateY(${(k * travel).toFixed(1)}px)`;
  let on = 0; stones.forEach((li, i) => { const b = li.getBoundingClientRect(); if (b.top < innerHeight * 0.6) on = i; });
  stones.forEach((li, i) => li.classList.toggle('on', i === on));
  years.textContent = stones[on].dataset.year;
}
if (car && rail) {
  rail.appendChild(car);
  let ticking = false;
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { shaftTick(); ticking = false; }); } }, { passive: true });
  addEventListener('resize', shaftTick); shaftTick();
}

/* ---------- design your lift ---------- */
const TYPES = {
  passenger: { name: 'Passenger lift', caps: [4, 6, 8, 10, 13, 15, 20], unit: 'persons', def: 8, max: 20, speed: '1.0 m/s', for: 'Apartments, offices, hotels, showrooms' },
  home: { name: 'Home lift', caps: [3, 4, 5, 6], unit: 'persons', def: 4, max: 6, speed: '0.5 m/s', for: 'Villas and independent houses' },
  hospital: { name: 'Hospital lift', caps: [13, 15, 20, 26], unit: 'persons', def: 15, max: 12, speed: '1.0 m/s', for: 'Stretcher and bed movement' },
  capsule: { name: 'Capsule / glass lift', caps: [6, 8, 10, 13], unit: 'persons', def: 8, max: 12, speed: '1.0 m/s', for: 'Malls, showrooms, atriums' },
  goods: { name: 'Goods lift', caps: [500, 1000, 1500, 2000, 3000], unit: 'kg', def: 1000, max: 10, speed: '0.5 m/s', for: 'Factories, warehouses, shops' },
  car: { name: 'Car lift', caps: [2500, 3000, 4000], unit: 'kg', def: 3000, max: 6, speed: '0.3 m/s', for: 'Parking and car showrooms' },
};
const DOORS = { centre: 'Auto centre opening', tele: 'Auto telescopic', glass: 'Glass auto door', swing: 'Manual swing' };
const FIN = { steel: 'Steel hairline', gold: 'Champagne gold', rose: 'Rose gold', black: 'Black mirror', glass: 'Panoramic glass' };
const cf = $('configForm'), pv = $('pvShaft');
let capV = 8, openT = null;
const val = (n) => cf.querySelector(`input[name="${n}"]:checked`)?.value;
function capChips(t) {
  const T = TYPES[t]; if (!T.caps.includes(capV)) capV = T.def;
  $('capLegend').textContent = T.unit === 'kg' ? 'Load' : 'Persons';
  $('cCap').innerHTML = T.caps.map((c) => `<label><input type="radio" name="capV" value="${c}" ${c === capV ? 'checked' : ''} /><span>${c} ${T.unit === 'kg' ? 'kg' : 'persons'}</span></label>`).join('');
  const fl = $('floors'); fl.max = T.max; if (Number(fl.value) > T.max) fl.value = T.max;
  // glass doors and finish only make sense for some lifts
  if (t === 'capsule' && val('finish') !== 'glass') cf.querySelector('input[name="finish"][value="glass"]').checked = true;
  if ((t === 'goods' || t === 'car') && val('door') === 'glass') cf.querySelector('input[name="door"][value="centre"]').checked = true;
}
function render(animate) {
  const t = val('type'), T = TYPES[t], d = val('door'), f = val('finish'), fl = Number($('floors').value), drive = val('drive');
  $('floorsOut').textContent = 'G+' + fl; $('pvInd').textContent = 'G+' + fl; $('pvName').textContent = T.name;
  pv.dataset.finish = f; pv.dataset.door = d;
  const people = $('pvPeople');
  if (t === 'goods') people.innerHTML = '<i class="box"></i><i class="box"></i><i class="box"></i>';
  else if (t === 'car') people.innerHTML = '<i class="car"></i>';
  else if (t === 'hospital') people.innerHTML = '<i class="bed"></i>';
  else people.innerHTML = Array.from({ length: Math.min(6, Math.max(2, Math.round(capV / 2.5))) }, () => '<i></i>').join('');
  const kg = T.unit === 'kg' ? capV : Math.round(capV * 68);
  $('pvSpec').innerHTML = [
    ['Capacity', T.unit === 'kg' ? capV + ' kg' : `${capV} persons · ${kg} kg`], ['Floors', `G+${fl} (${fl + 1} stops)`],
    ['Drive', drive], ['Speed', T.speed], ['Doors', DOORS[d]], ['Finish', FIN[f]],
  ].map(([k, v]) => `<li><span>${k}</span><b>${esc(v)}</b></li>`).join('');
  if (animate && !calm) { pv.classList.remove('open'); clearTimeout(openT); openT = setTimeout(() => pv.classList.add('open'), 650); } else pv.classList.add('open');
}
cf.addEventListener('change', (e) => { if (e.target.name === 'type') capChips(e.target.value); if (e.target.name === 'capV') capV = Number(e.target.value); render(true); });
$('floors').addEventListener('input', () => render(false));
capChips('passenger'); render(false);
const cfgIo = new IntersectionObserver((es) => { if (es[0].isIntersecting) { cfgIo.disconnect(); pv.classList.remove('open'); setTimeout(() => pv.classList.add('open'), 500); } }, { threshold: 0.4 });
cfgIo.observe(pv);
$('useConfig').addEventListener('click', () => {
  const t = val('type'), T = TYPES[t], ef = $('enquiryForm');
  const map = { passenger: 'Passenger lift', home: 'Home lift', hospital: 'Hospital / stretcher lift', capsule: 'Capsule / glass lift', goods: 'Goods lift', car: 'Car lift' };
  if (!ef) return;
  ef.liftType.value = map[t]; ef.floors.value = 'G+' + $('floors').value;
  ef.message.value = `${T.name}: ${T.unit === 'kg' ? capV + ' kg' : capV + ' persons'}, ${val('drive')}, ${DOORS[val('door')]}, ${FIN[val('finish')]} finish.`;
  setTimeout(() => ef.name.focus({ preventScroll: true }), 700);
});

/* ---------- clients by sector ---------- */
const I = (p) => `<svg viewBox="0 0 48 48" aria-hidden="true">${p}</svg>`;
const SECTORS = [
  { k: 'hospitals', n: 'Hospitals & clinics', d: 'Stretcher and bed lifts with deep cabins, soft start and stop, and battery rescue to the nearest floor.', i: I('<rect x="8" y="10" width="32" height="30" rx="2"/><path d="M24 17v12M18 23h12M8 40h32"/>') },
  { k: 'hotels', n: 'Hotels & hospitality', d: 'Quiet designer cabins for guests and sturdy service lifts for housekeeping and kitchens.', i: I('<path d="M6 36h36M10 36V22h28v14M10 26h28"/><path d="M14 22v-4a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v4"/>') },
  { k: 'showrooms', n: 'Showrooms & jewellers', d: 'Glass capsules and gold or rose-gold cabins that belong to the showroom, not just serve it.', i: I('<path d="M12 18l6-8h12l6 8-12 20z"/><path d="M12 18h24M18 10l6 8 6-8M24 18v20"/>') },
  { k: 'factories', n: 'Factories & warehouses', d: 'Goods lifts from 500 kg to several tonnes, built for loading trolleys, pallets and machinery.', i: I('<path d="M6 40V20l10 6v-6l10 6v-6l10 6V8h6v32z"/><path d="M14 34h4M24 34h4M34 34h4"/>') },
  { k: 'homes', n: 'Homes & villas', d: 'Compact home lifts that fit small shafts and low pits, with a ride quiet enough for a bedroom floor.', i: I('<path d="M8 22L24 9l16 13"/><path d="M12 19v20h24V19"/><path d="M21 39V28h6v11"/>') },
  { k: 'apartments', n: 'Apartments & societies', d: 'Passenger lifts for daily heavy use, with AMC so the building is never left without a lift.', i: I('<rect x="10" y="6" width="28" height="36" rx="1"/><path d="M16 12h4M28 12h4M16 19h4M28 19h4M16 26h4M28 26h4M21 42v-8h6v8"/>') },
  { k: 'offices', n: 'Offices & commercial', d: 'Fast, reliable passenger lifts for office towers, banks and commercial complexes.', i: I('<rect x="12" y="8" width="24" height="34"/><path d="M18 14h12M18 20h12M18 26h12M18 32h12M6 42h36"/>') },
  { k: 'public', n: 'Malls, schools & public places', d: 'Panoramic and passenger lifts for malls, schools, temples and other buildings open to all.', i: I('<path d="M6 40h36M10 40V18M38 40V18M24 6l18 10H6z"/><path d="M17 40V22M24 40V22M31 40V22"/>') },
];
let sectorClients = {};
function drawSectors() {
  const g = $('sectorGrid');
  g.innerHTML = SECTORS.map((s) => {
    const n = (sectorClients[s.k] || []).length;
    return `<button type="button" class="sector" data-k="${s.k}" aria-expanded="false" aria-controls="sd-${s.k}">${s.i}<h3>${esc(s.n)}</h3><p>${esc(s.d.split('.')[0])}.</p><span class="more">${n ? `See ${n} of our clients` : 'What we build'}</span></button>`;
  }).join('');
  g.addEventListener('click', (e) => {
    const b = e.target.closest('.sector'); if (!b) return;
    const was = b.getAttribute('aria-expanded') === 'true';
    g.querySelectorAll('.sector').forEach((x) => x.setAttribute('aria-expanded', 'false'));
    g.querySelector('.sector-detail')?.remove();
    if (was) return;
    b.setAttribute('aria-expanded', 'true');
    const s = SECTORS.find((x) => x.k === b.dataset.k); const list = sectorClients[s.k] || [];
    const det = document.createElement('div'); det.className = 'sector-detail'; det.id = 'sd-' + s.k;
    det.innerHTML = `<h4>${esc(s.n)}</h4><p class="lifts">${esc(s.d)}</p>${list.length ? `<ul>${list.map((c) => { const [name, city] = String(c).split('|').map((x) => x.trim()); return `<li>${esc(name)}${city ? `<span>${esc(city)}</span>` : ''}</li>`; }).join('')}</ul>` : ''}`;
    // put the detail after the last tile of the clicked tile's row
    const tiles = [...g.querySelectorAll('.sector')]; const cols = getComputedStyle(g).gridTemplateColumns.split(' ').length;
    const idx = tiles.indexOf(b); const end = Math.min(tiles.length - 1, Math.floor(idx / cols) * cols + cols - 1);
    tiles[end].after(det); requestAnimationFrame(() => det.classList.add('open'));
  });
}
drawSectors();
getDoc(doc(db, 'galleryConfig', 'site')).then((d) => { const x = d.data(); if (x?.sectors) { sectorClients = x.sectors; const g = $('sectorGrid'); const c = g.cloneNode(false); g.replaceWith(c); drawSectors(); } }).catch(() => {});

/* ---------- our work: draggable reel ---------- */
function fillReel() {
  const reel = $('reel');
  if (!photos.length) { reel.innerHTML = '<p class="empty"><a href="/gallery" target="_blank" rel="noopener">Open our photo gallery</a> to see our installations.</p>'; return; }
  reel.innerHTML = photos.slice(0, 18).map((p) => `<figure><a class="ph" href="/gallery" target="_blank" rel="noopener" draggable="false"><img loading="lazy" src="${pic(p)}" alt="${esc(p.title || 'Installation photo')}" /></a><figcaption><b>${esc(p.code || '')}</b><span>${esc(catNames[p.cat] || '')}</span></figcaption></figure>`).join('');
}
(() => {
  const reel = $('reel'); let down = false, sx = 0, sl = 0, moved = false;
  reel.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; down = true; moved = false; sx = e.clientX; sl = reel.scrollLeft; reel.classList.add('drag'); });
  addEventListener('pointermove', (e) => { if (!down) return; const dx = e.clientX - sx; if (Math.abs(dx) > 4) moved = true; reel.scrollLeft = sl - dx; });
  addEventListener('pointerup', () => { down = false; reel.classList.remove('drag'); });
  reel.addEventListener('click', (e) => { if (moved) { e.preventDefault(); moved = false; } }, true);
})();

// gallery settings: category names and the WhatsApp number the office keeps
getDoc(doc(db, 'galleryConfig', 'main')).then((d) => {
  const c = d.data() || {};
  (c.categories || []).forEach((x) => { catNames[x.k] = x.n; });
  if (photos.length) fillReel();
  const n = String(c.whatsapp || '').replace(/\D/g, '');
  if (n.length >= 10) document.querySelectorAll('.js-wa').forEach((a) => { a.href = 'https://wa.me/' + (n.length === 10 ? '91' + n : n) + '?text=' + encodeURIComponent('Hello Dee Cee Elevators, I would like to know about a lift.'); });
}).catch(() => {});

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
