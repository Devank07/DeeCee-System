/* The installation plan (from v2.31):
   Site ready → Dispatch 1 (door frames, motor, guide rails)
   → Stage 1 Scaffolding & C-channel → Stage 2 Guide rails → Stage 3 Motor → Stage 4 Door frames
   → Client's work (buffer, trap window, panel space, 3-phase line, earthing) + Civil work (motor mounting, door frame, cladding, LOP hole, shaft paint)
   → Dispatch 2 (cabin and the rest) → Stage 5 Cabin & mechanical → Stage 6 Wiring → Stage 7 Handover.
   Orders from before keep working: their old 8-step checklist and single dispatch are read into the new plan. */

export const STAGES = [
  { k: 's1', n: 1, label: 'Scaffolding & C-channel', phase: 1 },
  { k: 's2', n: 2, label: 'Guide rails installation', phase: 1 },
  { k: 's3', n: 3, label: 'Motor installation', phase: 1 },
  { k: 's4', n: 4, label: 'Door frame installation', phase: 1 },
  { k: 's5', n: 5, label: 'Cabin installation & mechanical work', phase: 2 },
  { k: 's6', n: 6, label: 'Wiring', phase: 2 },
];
export const CLIENT_WORK = ['Buffer making', 'Trap window', 'Space for panel', '3-phase line route', 'Earthing'];
export const CIVIL_WORK = ['Repair of motor mounting', 'Door frame grouting / fixing', 'Cladding work', 'Hole in wall for LOP', 'Paint of shaft'];
export const SITE_WORK = [...CLIENT_WORK, ...CIVIL_WORK];
export const stageName = (s) => `Stage ${s.n} — ${s.label}`;

// what the material for each dispatch usually is (editable on the challan)
export const DISPATCH_LINES = {
  1: (n) => [`Guide rails & brackets (set) × ${n}`, `Door frames (set) × ${n}`, `Machine / motor × ${n}`],
  2: (n) => [`Car frame & cabin × ${n}`, `Car door & landing doors (set) × ${n}`, `Controller / panel × ${n}`, `Ropes / belts & counterweight (set) × ${n}`, `Wiring & travelling cable (set) × ${n}`, `LOP / COP (set) × ${n}`],
};

// the old 8-step checklist, read into the new stages for orders from before
const OLD = { s1: ['Scaffolding & plumbing'], s2: ['Guide rails & brackets'], s3: ['Machine & controller'], s4: ['Landing doors & car door'], s5: ['Car frame & cabin', 'Counterweight & ropes / belts'], s6: ['Wiring & travelling cable', 'Testing & commissioning'] };
const isNew = (p) => !!p?.install?.stages;

export function stageDone(p, k) {
  if (isNew(p)) return !!p.install.stages[k];
  const old = p?.install?.steps || {};
  return OLD[k].every((x) => old[x]);
}
export const stagesDone = (p) => STAGES.filter((s) => stageDone(p, s.k));
export const phaseDone = (p, phase) => STAGES.filter((s) => s.phase === phase).every((s) => stageDone(p, s.k));

// client's work + civil work ticked (by the site team or the office)
export function siteWorkDone(p) {
  const w = p?.install?.siteWork || {};
  const legacy = !p?.install?.siteWork && !isNew(p) && stageDone(p, 's5'); // old orders that are past it
  const done = SITE_WORK.filter((x) => legacy || w[x]);
  return { done, count: done.length, total: SITE_WORK.length, all: done.length === SITE_WORK.length, pending: SITE_WORK.filter((x) => !done.includes(x)) };
}

// installation % — our six stages (stage 7 is the handover)
export const installPct = (p) => Math.round((stagesDone(p).length / STAGES.length) * 100);
export const installComplete = (p) => STAGES.every((s) => stageDone(p, s.k));

/* ---- the two dispatches ---- */
const CUTOVER = Date.UTC(2026, 11, 22); // a single dispatch before this date carried everything
const SENT = ['Dispatched', 'Delivered'];
export const matOf = (p, phase) => (phase === 2 ? p?.material2 : p?.material) || {};
export const matKey = (phase) => (phase === 2 ? 'material2' : 'material');
export function oldSingleDispatch(p) {
  const m = p?.material || {};
  return !p?.material2 && SENT.includes(m.status) && (m.at || m.deliveredAt || 0) < CUTOVER;
}
export function matStatus(p, phase) {
  if (phase === 2 && oldSingleDispatch(p)) return p.material.status;
  return matOf(p, phase).status || 'Pending';
}
export const sent = (p, phase) => SENT.includes(matStatus(p, phase));
export const delivered = (p, phase) => matStatus(p, phase) === 'Delivered';
