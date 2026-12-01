export const ROLES = {
  admin: 'Admin / Owner',
  sales: 'Sales',
  drawing: 'Drawing Team',
  stores: 'Material & Dispatch',
  projects: 'Installation Manager',
  service: 'Service & AMC',
  accounts: 'Accounts',
  technician: 'Technician (site team)',
  client: 'Client',
};
export const OFFICE_ROLES = ['admin', 'sales', 'drawing', 'stores', 'projects', 'service', 'accounts'];

export const DEPARTMENTS = ['Management', 'Sales', 'Drawing', 'Installation', 'Service', 'Material & Dispatch', 'Accounts', 'Office'];

// Which pages each role sees (in sidebar order)
// Side menu, grouped by department. Each person only sees the items (and groups) their role uses.
export const NAV_GROUPS = [
  { key: 'home', label: '' },
  { key: 'sales', label: 'Sales' },
  { key: 'projects', label: 'Projects & site' },
  { key: 'money', label: 'Money' },
  { key: 'team', label: 'Team' },
  { key: 'admin', label: 'Admin' },
];
export const NAV = [
  { key: 'dashboard', label: 'My day', icon: '◧', roles: OFFICE_ROLES, group: 'home' },
  { key: 'tasks', label: 'Tasks', icon: '☑', roles: OFFICE_ROLES, group: 'home' },
  { key: 'enquiries', label: 'Enquiries & Quotes', icon: '✦', roles: ['admin', 'sales'], group: 'sales' },
  { key: 'clients', label: 'Clients', icon: '◉', roles: ['admin', 'sales', 'service', 'accounts'], group: 'sales' },
  { key: 'gallery', label: 'Client gallery', icon: '▣', roles: ['admin', 'sales'], group: 'sales' },
  { key: 'orders', label: 'Orders', icon: '▤', roles: OFFICE_ROLES, group: 'projects' },
  { key: 'inventory', label: 'Material & Stock', icon: '▦', roles: ['admin', 'stores', 'projects'], group: 'projects' },
  { key: 'service', label: 'Service & AMC', icon: '⚙', roles: ['admin', 'service', 'projects'], group: 'projects' },
  { key: 'tech', label: 'Field App', icon: '⚒', roles: ['admin', 'technician', 'projects', 'service'], group: 'projects' },
  { key: 'billing', label: 'Billing & Payments', icon: '₹', roles: ['admin', 'accounts'], group: 'money' },
  { key: 'reports', label: 'Reports', icon: '◔', roles: ['admin', 'accounts'], group: 'money' },
  { key: 'staff', label: 'Staff & Teams', icon: '☺', roles: ['admin', 'accounts', 'projects', 'service'], group: 'team' },
  { key: 'calendar', label: 'Team calendar', icon: '▦', roles: ['admin', 'projects', 'service'], group: 'team' },
  { key: 'audit', label: 'Audit Log', icon: '☰', roles: ['admin'], group: 'admin' },
  { key: 'settings', label: 'Settings & Users', icon: '⚙︎', roles: ['admin'], group: 'admin' },
];

export const PROJECT_STATUSES = ['Enquiry', 'Order', 'On Hold', 'Completed', 'Lost', 'Cancelled'];
export const ENQ_STATUSES = ['New', 'Contacted', 'Site Visit', 'Quoted', 'Negotiation'];
export const LEAD_SOURCES = ['Website', 'WhatsApp', 'Phone', 'Referral', 'Architect / Builder', 'IndiaMART', 'Walk-in', 'Existing client', 'Other'];
export const MATERIAL_STATUSES = ['Pending', 'Requested', 'Procuring', 'Ready to dispatch', 'Dispatched', 'Delivered'];
export const TEAM_TYPES = ['Installation', 'Service'];

export const SITE_CHECKLIST = [
  'Shaft construction complete & plastered',
  'Pit ready, dry & at correct depth',
  'Machine room / top lifting hook ready',
  'Door openings at all floors as per drawing',
  '3-phase power supply available at site',
  'Scaffolding arranged',
  'Safe storage space for material',
];
export const INSTALL_STEPS = [
  'Scaffolding & plumbing',
  'Guide rails & brackets',
  'Machine & controller',
  'Car frame & cabin',
  'Counterweight & ropes / belts',
  'Landing doors & car door',
  'Wiring & travelling cable',
  'Testing & commissioning',
];

export const DEFAULT_MILESTONES = [
  { name: 'Advance on order', percent: 40 },
  { name: 'Before material dispatch', percent: 40 },
  { name: 'On installation complete', percent: 15 },
  { name: 'On handover', percent: 5 },
];

export const LIFT_TYPES = ['Passenger', 'Home Lift', 'Hospital / Stretcher', 'Goods', 'Car Lift', 'Dumbwaiter', 'Hydraulic', 'Capsule / Glass', 'Escalator'];
export const DOOR_TYPES = ['Auto Centre Opening', 'Auto Side Opening', 'Manual Swing', 'Collapsible', 'Imperforate Telescopic'];
export const DRIVES = ['MRL (Gearless)', 'Machine Room (Geared)', 'Machine Room (Gearless)', 'Hydraulic'];

export const COMPLAINT_STATUSES = ['Open', 'Assigned', 'In Progress', 'Resolved', 'Closed'];
export const PRIORITIES = ['Low', 'Normal', 'High', 'Critical (Trapped / Stuck)'];
export const AMC_TYPES = ['Comprehensive', 'Non-Comprehensive', 'Labour Only'];
export const VISIT_TYPES = ['AMC Preventive Visit', 'Breakdown / Complaint', 'Installation Work', 'Site Survey', 'Testing & Commissioning'];
export const PAY_MODES = ['Bank Transfer / NEFT', 'UPI', 'Cheque', 'Cash', 'Other'];
// What the reference box asks for, by payment mode (cash needs no reference)
export const payRefInfo = (mode) => ({
  'Bank Transfer / NEFT': { label: 'UTR no.', hint: 'UTR / reference no. from the bank transfer', need: true },
  UPI: { label: 'UPI transaction ID', hint: 'Transaction / UTR ID shown in your UPI app', need: true },
  Cheque: { label: 'Cheque no.', hint: 'Cheque number and bank', need: true },
  Cash: { label: 'Received by (optional)', hint: 'Name of the person who took the cash', need: false },
}[mode] || { label: 'Reference (optional)', hint: 'Any reference number', need: false });
export const PO_STATUSES = ['Draft', 'Ordered', 'Received', 'Cancelled'];
export const ITEM_CATEGORIES = ['Machine / Motor', 'Controller', 'Doors', 'Cabin', 'Guide Rails', 'Ropes & Belts', 'Electrical', 'Safety Devices', 'Hardware', 'Spares', 'Other'];
export const UNITS = ['Nos', 'Set', 'Mtr', 'Kg', 'Ltr', 'Box', 'Roll'];

export const AMC_CHECKLIST = [
  'Machine & gearbox oil level',
  'Brake operation & lining',
  'Ropes / belts condition',
  'Door operation & sensors',
  'Car & landing buttons',
  'Emergency alarm & intercom',
  'ARD / rescue device',
  'Limit switches & safety gear',
  'Pit cleaned & checked',
  'Lighting & fan in cabin',
];

// GST state codes (first two digits of a GSTIN)
export const STATES = [
  ['01', 'Jammu and Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'], ['05', 'Uttarakhand'],
  ['06', 'Haryana'], ['07', 'Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'], ['10', 'Bihar'], ['11', 'Sikkim'],
  ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'], ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'],
  ['18', 'Assam'], ['19', 'West Bengal'], ['20', 'Jharkhand'], ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'],
  ['24', 'Gujarat'], ['26', 'Dadra and Nagar Haveli and Daman and Diu'], ['27', 'Maharashtra'], ['29', 'Karnataka'], ['30', 'Goa'],
  ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'], ['35', 'Andaman and Nicobar Islands'],
  ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh'],
];
export const STATE_NAMES = STATES.map((s) => s[1]);
export const stateCode = (name) => STATES.find((s) => s[1] === name)?.[0] || '';
export const stateFromGstin = (g) => STATES.find((s) => s[0] === String(g || '').slice(0, 2))?.[1] || '';

// Elevator heights: the height picks the cabin height and the door (clear) height that go with it
export const LIFT_HEIGHTS = [
  { k: '7ft', n: '7 ft', car: 2100, doors: [2000] },
  { k: '8ft', n: '8 ft', car: 2400, doors: [2150, 2300] },
  { k: '9ft', n: '9 ft', car: 2700, doors: [2600] },
];
// Standard door clear widths (mm)
export const DOOR_WIDTHS = [600, 650, 700, 800, 900, 1000, 1100, 1200];
// Which height class a cabin / door height pair belongs to (null = custom size)
export const heightClassOf = (carH, entH) => LIFT_HEIGHTS.find((h) => Number(carH) === h.car && (!entH || h.doors.includes(Number(entH)))) || null;

// Door: how it opens + what it is made of → one line printed on the quotation
export const DOOR_OPS = [
  { k: 'central', n: 'Automatic Central Opening' },
  { k: 'tele', n: 'Automatic Telescopic Side Opening' },
  { k: 'manual', n: 'Manual' },
];
export const DOOR_DIRS = ['Left to Right', 'Right to Left'];
export const DOOR_PANELS = ['Full Glass', 'Half Glass', 'Solid'];
export const doorText = ({ op, dir, panel }) => {
  const o = DOOR_OPS.find((d) => d.k === op) || DOOR_OPS[0];
  return `${o.n}${op === 'tele' ? ` (${dir || DOOR_DIRS[0]})` : ''} — ${panel || 'Full Glass'} Door`;
};
// Read the choices back from a saved door line (also works for older quotations)
export const doorParts = (s = '') => ({
  op: /manual/i.test(s) ? 'manual' : /telescopic|side opening/i.test(s) ? 'tele' : 'central',
  dir: /right to left/i.test(s) ? 'Right to Left' : 'Left to Right',
  panel: /half glass/i.test(s) ? 'Half Glass' : /glass/i.test(s) ? 'Full Glass' : 'Solid',
});
