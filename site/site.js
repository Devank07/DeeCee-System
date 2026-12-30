// Company website: live photos from the client gallery, the floor display, and the two forms
// (enquiry and lift problem) that land in the Company OS — webRequests, see firestore.rules.
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, doc, getDoc, getDocs, query, where, limit, addDoc, serverTimestamp } from 'firebase/firestore/lite';
import { firebaseConfig } from '../src/firebaseConfig';

const $ = (id) => document.getElementById(id);
const db = getFirestore(initializeApp(firebaseConfig));
const GALLERY = 'https://deecee-elevators.web.app/gallery';
$('yr').textContent = new Date().getFullYear();

/* ---------- floor display ---------- */
const floors = [...document.querySelectorAll('[data-floor]')];
$('floorList').innerHTML = floors.slice().reverse().map((s) => `<li><a href="#${s.id || 'main'}" data-to="${s.dataset.floor}" title="${s.dataset.name}">${s.dataset.floor}</a></li>`).join('');
let cur = 'G';
const order = floors.map((s) => s.dataset.floor);
const setFloor = (f) => {
  if (f === cur) return;
  $('floorArrow').classList.toggle('down', order.indexOf(f) > order.indexOf(cur));
  cur = f; $('floorNo').textContent = f;
  document.querySelectorAll('#floorList a').forEach((a) => a.classList.toggle('on', a.dataset.to === f));
  const id = floors.find((s) => s.dataset.floor === f)?.id;
  document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + id));
};
document.querySelector('#floorList a[data-to="G"]')?.classList.add('on');
const io = new IntersectionObserver((es) => { es.forEach((e) => { if (e.isIntersecting) setFloor(e.target.dataset.floor); }); }, { rootMargin: '-45% 0px -50% 0px' });
floors.forEach((s) => io.observe(s));

/* ---------- photos from the gallery (only photos the office made public) ---------- */
const isImg = (s) => typeof s === 'string' && s.startsWith('data:image/');
const pic = (p) => (isImg(p.thumb) ? p.thumb : p.thumbUrl || '');
async function photos() {
  const ok = (d) => ({ id: d.id, ...d.data() });
  const pinned = (await getDocs(query(collection(db, 'gallery'), where('hidden', '==', false), where('pin', '==', true), limit(40)))).docs.map(ok);
  let list = pinned.filter((p) => p.type !== 'video' && pic(p));
  if (list.length < 12) {
    const more = (await getDocs(query(collection(db, 'gallery'), where('hidden', '==', false), limit(40)))).docs.map(ok);
    more.forEach((p) => { if (p.type !== 'video' && pic(p) && !list.some((x) => x.id === p.id)) list.push(p); });
  }
  return list.sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || (b.at || 0) - (a.at || 0));
}
function showPhotos(list) {
  const byCat = (k) => list.find((p) => p.cat === k);
  // hero: a pinned cabin or project photo
  const hero = byCat('cabins') || byCat('projects') || byCat('home') || list[0];
  const fig = document.querySelector('.hero-pic');
  if (hero) {
    const img = $('heroImg');
    img.onload = () => requestAnimationFrame(() => fig.classList.add('open'));
    img.src = pic(hero); img.alt = hero.title || 'Lift cabin by Dee Cee Elevators'; img.hidden = false;
    if (hero.code) $('heroCap').textContent = `Photo ${hero.code} — from our own installations.`;
  } else fig.classList.add('open');
  document.querySelectorAll('.kind').forEach((k) => {
    const p = byCat(k.dataset.cat); const box = k.querySelector('.kind-pic');
    if (p) box.innerHTML = `<img loading="lazy" src="${pic(p)}" alt="${(p.title || k.querySelector('h3').textContent).replace(/"/g, '')}" />`;
  });
  const grid = $('work-grid');
  const pick = list.slice(0, 8);
  grid.innerHTML = pick.length
    ? pick.map((p) => `<a href="${GALLERY}" target="_blank" rel="noopener" aria-label="Photo ${p.code || ''} — open the gallery"><img loading="lazy" src="${pic(p)}" alt="${(p.title || 'Installation photo').replace(/"/g, '')}" />${p.code ? `<span>${p.code}</span>` : ''}</a>`).join('')
    : `<p class="empty">Photos are on their way. <a href="${GALLERY}" target="_blank" rel="noopener">Open the gallery</a>.</p>`;
}
photos().then(showPhotos).catch(() => { document.querySelector('.hero-pic').classList.add('open'); $('work-grid').innerHTML = `<p class="empty"><a href="${GALLERY}" target="_blank" rel="noopener">Open our photo gallery</a> to see our installations.</p>`; });

// the WhatsApp number the office keeps in the gallery settings
getDoc(doc(db, 'galleryConfig', 'main')).then((d) => {
  const n = String(d.data()?.whatsapp || '').replace(/\D/g, '');
  if (n.length >= 10) document.querySelectorAll('.js-wa').forEach((a) => { a.href = 'https://wa.me/' + (n.length === 10 ? '91' + n : n) + '?text=' + encodeURIComponent('Hello Dee Cee Elevators, I would like to know about a lift.'); });
}).catch(() => {});

/* ---------- forms ---------- */
// "Ask for an AMC quotation" and similar links pick the type of lift in the form
document.querySelectorAll('a[data-type]').forEach((a) => a.addEventListener('click', () => { const s = $('enquiryForm').liftType; s.value = a.dataset.type; }));

const phoneOk = (v) => /^(\+?91[ -]?)?[6-9]\d{9}$/.test(v.replace(/[\s-]/g, ''));
function wire(form) {
  const msg = form.querySelector('.msg');
  const fail = (el, text) => { el?.setAttribute('aria-invalid', 'true'); el?.focus(); msg.className = 'msg err'; msg.textContent = text; };
  form.addEventListener('input', (e) => e.target.removeAttribute('aria-invalid'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form).entries());
    if (f.website) return; // filled only by bots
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
        ? `<h3>Sent to the service team</h3><p>We will call you on ${data.phone}. If someone is stuck in the lift, call <a href="tel:+919837221980">+91 98372 21980</a> now.</p>`
        : `<h3>Thank you, ${data.name.split(' ')[0].replace(/[<>&]/g, '')}</h3><p>We will call you on ${data.phone} within one working day to fix a time for the free site survey.</p>`;
      form.replaceWith(done); done.focus();
    } catch {
      btn.disabled = false; msg.className = 'msg err';
      msg.innerHTML = 'Could not send just now. Please call <a href="tel:+919837221980">+91 98372 21980</a> or message us on WhatsApp.';
    }
  });
}
wire($('enquiryForm'));
wire($('problemForm'));
