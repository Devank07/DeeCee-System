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
  { key: 'admin', label: 'Settings' },
];
export const NAV = [
  { key: 'dashboard', label: 'My day', roles: OFFICE_ROLES, group: 'home' },
  { key: 'tasks', label: 'Tasks', roles: OFFICE_ROLES, group: 'home' },
  { key: 'enquiries', label: 'Enquiries & Quotes', roles: ['admin', 'sales'], group: 'sales' },
  { key: 'clients', label: 'Clients', roles: ['admin', 'sales', 'service', 'accounts', 'projects'], group: 'sales' },
  { key: 'gallery', label: 'Client gallery', roles: ['admin', 'sales'], group: 'sales' },
  { key: 'orders', label: 'Orders', roles: OFFICE_ROLES, group: 'projects' },
  { key: 'drawings', label: 'Drawings', roles: ['admin', 'drawing', 'sales', 'projects'], group: 'projects' },
  { key: 'live', label: 'Live board', roles: ['admin', 'projects', 'service'], group: 'projects' },
  { key: 'inventory', label: 'Material & Stock', roles: ['admin', 'stores', 'projects'], group: 'projects' },
  { key: 'service', label: 'Service & AMC', roles: ['admin', 'service', 'projects'], group: 'projects' },
  { key: 'tech', label: 'Field App', roles: ['admin', 'technician', 'projects', 'service'], group: 'projects' },
  { key: 'billing', label: 'Billing & Payments', roles: ['admin', 'accounts', 'sales'], group: 'money' },
  { key: 'reports', label: 'Reports', roles: ['admin', 'accounts'], group: 'money' },
  { key: 'staff', label: 'Staff & Teams', roles: ['admin', 'accounts', 'projects', 'service'], group: 'team' },
  { key: 'calendar', label: 'Calendar', roles: ['admin', 'projects', 'service', 'sales', 'accounts', 'drawing', 'stores'], group: 'team' },
  { key: 'audit', label: 'Audit Log', roles: ['admin'], group: 'admin' },
  { key: 'settings', label: 'Settings & Users', roles: ['admin'], group: 'admin' },
  { key: 'me', label: 'My settings', roles: OFFICE_ROLES, group: 'admin' },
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
export const AMC_TYPES = ['Comprehensive', 'Non-Comprehensive', 'Labour Only', 'Free service'];
export const VISIT_TYPES = ['AMC Preventive Visit', 'Breakdown / Complaint', 'Installation Work', 'Site Survey', 'Testing & Commissioning'];
export const PAY_MODES = ['Bank Transfer / NEFT', 'UPI', 'Cheque', 'Cash', 'Other'];
// What the reference box asks for, by payment mode (cash needs no reference)
export const payRefInfo = (mode) => ({
  'Bank Transfer / NEFT': { label: 'UTR no.', hint: 'UTR / reference no. from the bank transfer', need: true },
  UPI: { label: 'UPI transaction ID', hint: 'Transaction / UTR ID shown in your UPI app', need: true },
  Cheque: { label: 'Cheque no.', hint: 'Number printed on the cheque', need: true },
  Cash: { label: 'Received by (optional)', hint: 'Name of the person who took the cash', need: false },
}[mode] || { label: 'Reference (optional)', hint: 'Any reference number', need: false });
// banks for the cheque's bank box (type any other)
export const BANKS = ['State Bank of India', 'Punjab National Bank', 'Bank of Baroda', 'Canara Bank', 'Union Bank of India', 'Bank of India', 'Indian Bank', 'Central Bank of India', 'Indian Overseas Bank', 'UCO Bank', 'Bank of Maharashtra', 'Punjab & Sind Bank', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank', 'IndusInd Bank', 'Yes Bank', 'IDBI Bank', 'IDFC First Bank', 'Federal Bank', 'AU Small Finance Bank', 'Bandhan Bank', 'RBL Bank', 'South Indian Bank', 'Karur Vysya Bank', 'City Union Bank', 'Prathama UP Gramin Bank', 'Aryavart Bank', 'Baroda UP Bank'];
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

// City → state, so typing the city fills the state (only when the state box is empty or was filled this way)
const CITY_STATE = {
  ...Object.fromEntries(['agra', 'aligarh', 'allahabad', 'prayagraj', 'ambedkar nagar', 'amroha', 'auraiya', 'ayodhya', 'faizabad', 'azamgarh', 'badaun', 'bahraich', 'ballia', 'banda', 'barabanki', 'bareilly', 'basti', 'bijnor', 'bulandshahr', 'chandauli', 'deoria', 'etah', 'etawah', 'farrukhabad', 'fatehpur', 'firozabad', 'noida', 'greater noida', 'ghaziabad', 'ghazipur', 'gonda', 'gorakhpur', 'hamirpur', 'hapur', 'hardoi', 'hathras', 'jalaun', 'jaunpur', 'jhansi', 'kannauj', 'kanpur', 'kasganj', 'kaushambi', 'lakhimpur', 'lalitpur', 'lucknow', 'maharajganj', 'mahoba', 'mainpuri', 'mathura', 'vrindavan', 'mau', 'meerut', 'mirzapur', 'moradabad', 'muzaffarnagar', 'pilibhit', 'pratapgarh', 'raebareli', 'rampur', 'saharanpur', 'sambhal', 'shahjahanpur', 'shamli', 'sitapur', 'sonbhadra', 'sultanpur', 'unnao', 'varanasi', 'tundla', 'shikohabad', 'khurja', 'modinagar', 'loni', 'fatehabad'].map((c) => [c, 'Uttar Pradesh'])),
  ...Object.fromEntries(['jaipur', 'jodhpur', 'udaipur', 'kota', 'ajmer', 'bikaner', 'alwar', 'bhilwara', 'bharatpur', 'sikar', 'pali', 'tonk', 'kishangarh', 'beawar', 'hanumangarh', 'sri ganganagar', 'ganganagar', 'dholpur', 'bhiwadi', 'neemrana', 'chittorgarh', 'jhunjhunu', 'barmer', 'jaisalmer', 'nagaur', 'sawai madhopur', 'bundi', 'banswara', 'dungarpur', 'karauli', 'dausa', 'mount abu', 'sirohi', 'churu', 'jhalawar', 'pushkar'].map((c) => [c, 'Rajasthan'])),
  ...Object.fromEntries(['delhi', 'new delhi'].map((c) => [c, 'Delhi'])),
  ...Object.fromEntries(['gurugram', 'gurgaon', 'faridabad', 'panipat', 'ambala', 'yamunanagar', 'rohtak', 'hisar', 'karnal', 'sonipat', 'panchkula', 'bhiwani', 'sirsa', 'bahadurgarh', 'jind', 'thanesar', 'kurukshetra', 'kaithal', 'rewari', 'palwal', 'manesar', 'narnaul', 'hodal'].map((c) => [c, 'Haryana'])),
  ...Object.fromEntries(['bhopal', 'indore', 'gwalior', 'jabalpur', 'ujjain', 'sagar', 'dewas', 'satna', 'ratlam', 'rewa', 'morena', 'bhind', 'datia', 'shivpuri', 'guna', 'chhindwara', 'khandwa', 'burhanpur', 'vidisha', 'katni', 'singrauli'].map((c) => [c, 'Madhya Pradesh'])),
  ...Object.fromEntries(['dehradun', 'haridwar', 'roorkee', 'haldwani', 'rudrapur', 'kashipur', 'rishikesh', 'nainital', 'mussoorie', 'kotdwar'].map((c) => [c, 'Uttarakhand'])),
  ...Object.fromEntries(['ludhiana', 'amritsar', 'jalandhar', 'patiala', 'bathinda', 'mohali', 'pathankot', 'hoshiarpur', 'moga', 'firozpur', 'phagwara', 'zirakpur'].map((c) => [c, 'Punjab'])),
  ...Object.fromEntries(['chandigarh'].map((c) => [c, 'Chandigarh'])),
  ...Object.fromEntries(['shimla', 'solan', 'mandi', 'dharamshala', 'kullu', 'manali', 'baddi'].map((c) => [c, 'Himachal Pradesh'])),
  ...Object.fromEntries(['jammu', 'srinagar', 'katra'].map((c) => [c, 'Jammu and Kashmir'])),
  ...Object.fromEntries(['ahmedabad', 'surat', 'vadodara', 'rajkot', 'bhavnagar', 'jamnagar', 'gandhinagar', 'junagadh', 'anand', 'navsari', 'morbi', 'vapi', 'bharuch', 'mehsana'].map((c) => [c, 'Gujarat'])),
  ...Object.fromEntries(['mumbai', 'pune', 'nagpur', 'nashik', 'thane', 'aurangabad', 'solapur', 'kolhapur', 'amravati', 'navi mumbai', 'kalyan', 'vasai', 'akola', 'latur', 'jalgaon'].map((c) => [c, 'Maharashtra'])),
  ...Object.fromEntries(['patna', 'gaya', 'bhagalpur', 'muzaffarpur', 'darbhanga', 'purnia', 'arrah', 'begusarai'].map((c) => [c, 'Bihar'])),
  ...Object.fromEntries(['kolkata', 'howrah', 'durgapur', 'asansol', 'siliguri'].map((c) => [c, 'West Bengal'])),
  ...Object.fromEntries(['bengaluru', 'bangalore', 'mysuru', 'mysore', 'hubli', 'mangaluru', 'mangalore', 'belagavi'].map((c) => [c, 'Karnataka'])),
  ...Object.fromEntries(['chennai', 'coimbatore', 'madurai', 'tiruchirappalli', 'salem'].map((c) => [c, 'Tamil Nadu'])),
  ...Object.fromEntries(['hyderabad', 'secunderabad', 'warangal'].map((c) => [c, 'Telangana'])),
  ...Object.fromEntries(['visakhapatnam', 'vijayawada', 'guntur', 'tirupati'].map((c) => [c, 'Andhra Pradesh'])),
  ...Object.fromEntries(['kochi', 'thiruvananthapuram', 'kozhikode', 'thrissur'].map((c) => [c, 'Kerala'])),
  ...Object.fromEntries(['bhubaneswar', 'cuttack', 'rourkela', 'puri'].map((c) => [c, 'Odisha'])),
  ...Object.fromEntries(['ranchi', 'jamshedpur', 'dhanbad', 'bokaro'].map((c) => [c, 'Jharkhand'])),
  ...Object.fromEntries(['raipur', 'bhilai', 'bilaspur', 'durg', 'korba'].map((c) => [c, 'Chhattisgarh'])),
  ...Object.fromEntries(['guwahati', 'dibrugarh', 'silchar'].map((c) => [c, 'Assam'])),
  ...Object.fromEntries(['panaji', 'margao', 'vasco da gama'].map((c) => [c, 'Goa'])),
};
export const stateOfCity = (city) => CITY_STATE[String(city || '').trim().toLowerCase().replace(/\s+/g, ' ')] || '';
