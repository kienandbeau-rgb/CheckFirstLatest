// CV format regression suite.
//
// Every CV here is invented. Each one is a format that arrives from real UK candidates: en-dash
// bullets, emoji headings, pipe-delimited Word tables, two-column pastes, MM/YYYY date ranges, a CV
// with no name, a CV flattened into one line, an expired licence, a 40-word bullet. The point is not
// to score them well or badly, but to prove the parser reads their structure instead of guessing.
import {readFileSync} from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lines = readFileSync(path.join(root, 'index.html'), 'utf8').split('\n');
const start = lines.findIndex(l => l.startsWith('const STORAGE_KEY'));
const end = lines.findIndex(l => l.startsWith('function getActiveKitKind'));
if (start === -1 || end === -1 || end <= start) {
  console.error('FAIL could not locate the app script block');
  process.exit(1);
}

let failures = 0;
function check(name, actual, expected) {
  const ok = Object.is(actual, expected);
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` — got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`}`);
}
function ok(name, condition, detail = '') {
  if (!condition) failures++;
  console.log(`${condition ? 'PASS' : 'FAIL'} ${name}${condition || !detail ? '' : ` — ${detail}`}`);
}

const vals = {cvText: '', jobTitle: '', companyName: '', exportThemeMode: '', proxyUrl: '', geminiKey: '', extraInfo: ''};
const store = {};
const sandbox = {
  console: {log() {}, warn() {}, error() {}}, Date, Math, JSON, URL, URLSearchParams, TextEncoder, TextDecoder, setTimeout, clearTimeout, structuredClone,
  document: {
    getElementById: id => ({value: vals[id] ?? '', style: {}, checked: false, textContent: '', innerHTML: '', className: '', classList: {add() {}, remove() {}, contains: () => false, toggle() {}}, addEventListener() {}, querySelectorAll: () => []}),
    querySelector: () => null, body: {classList: {add() {}, remove() {}}}, addEventListener() {}, createElement: () => ({style: {}})
  },
  localStorage: {getItem: k => store[k] ?? null, setItem: (k, v) => {store[k] = v;}, removeItem: k => {delete store[k];}},
  sessionStorage: {getItem: () => null, setItem() {}, removeItem() {}},
  location: {protocol: 'file:', hash: '', pathname: '/', search: ''},
  navigator: {clipboard: {writeText: async () => {}}, language: 'en-GB'},
  window: {}, alert() {}, confirm() {},
  fetch: async () => { throw new Error('no network in this suite'); },
  Blob: class {}, Response: class {}, DecompressionStream: class {}
};
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(lines.slice(start, end).join('\n') + `
globalThis.__cv = {analyzeCvHealth, extractCvAndAdvertContext, buildDeterministicDrafts, auditZeroFabrication, stripNegatedClaims};
`, sandbox, {timeout: 30000});
const api = sandbox.__cv;

const advert = `Warehouse Team Leader
Weald Trade Supplies - Leeds LS12 4AB
£28,500 per annum, 40 hours per week, Monday to Friday 07:00-15:30

Duties:
- Allocate work across the picking team and monitor accuracy
- Carry out stock counts and investigate discrepancies
- Use handheld scanners and the warehouse system

Requirements:
- Two years of warehouse experience
- Own transport essential due to shift times`;

const CASES = [
  {
    name: 'plain single-dash CV',
    cv: `Jordan Blake
jordan.blake@example.com | 07700 900123 | Leeds LS12

SUMMARY
Care assistant with 3 years of experience in residential care.

EXPERIENCE
Care Assistant - Meadow Lodge Care Home (2021-2024)
- Supported 12 residents with personal care and mobility
- Completed medication prompts and daily records
- Worked night shifts across a 42-bed home

EDUCATION
Level 2 Health and Social Care, Leeds College (2019)`,
    expect: {name: 'Jordan Blake', roles: 1, bullets: 3, sections: ['summary', 'experience', 'education']}
  },
  {
    name: 'em-dash bullets (used to glue every duty onto the heading)',
    cv: `AMY CLARKE
AMY.CLARKE@EXAMPLE.COM - 07700 900321 - SHEFFIELD S2

EXPERIENCE
SUPERVISOR - THE GADGET SHOP - 2018 - PRESENT
— Supervised a team of five across a 4,000 sq ft store
— Reconciled tills totalling £8,000 per day
— Cut stock discrepancies by 15% through weekly counts`,
    expect: {name: 'AMY CLARKE', roles: 1, bullets: 3, sections: ['experience']}
  },
  {
    name: 'emoji headings and square bullets',
    cv: `Kai Robinson
kai.robinson@example.com
Leeds LS9

🚀 PROFILE
Fast learner with 2 years in food production.

💼 EXPERIENCE
Production Operative - Fox's Biscuits (2022 - Present)
▪ Operated two packing lines producing 3,000 packs an hour
▪ Completed quality checks every 30 minutes

📚 EDUCATION
Level 2 Food Safety`,
    expect: {name: 'Kai Robinson', roles: 1, bullets: 2, sections: ['summary', 'experience', 'education']}
  },
  {
    name: 'pipe-delimited Word table',
    cv: `| Name | Tomasz Kowalski |
| Email | t.kowalski@example.com |

| EXPERIENCE | |
| Production Operative | Walkers Snacks |
| 2020 - 2024 | Ran two packing lines, 8-hour shifts |
| Machine Operator | Plastics Direct |
| 2017 - 2020 | Set up moulding machines |`,
    expect: {name: 'Tomasz Kowalski', roles: 2, bullets: 0, sections: ['experience']}
  },
  {
    name: 'MM/YYYY date ranges',
    cv: `Nadia Hussain
nadia.hussain@example.com
Bradford BD1

EMPLOYMENT HISTORY
Pharmacy Dispenser | Boots | 01/2019 - 06/2024
- Dispensed 200 prescriptions per day
- Checked stock and ordered controlled drugs

Counter Assistant | Rowlands Pharmacy | 09/2016 - 12/2018
- Served 80 customers a day`,
    expect: {name: 'Nadia Hussain', roles: 2, bullets: 3, sections: ['experience']}
  },
  {
    name: 'two-column paste',
    cv: `SAM OKAFOR
Norwich NR1 3AB
07700 900123

SKILLS                    EXPERIENCE
Sage 50                   Office Administrator | Norse Community Services
Excel                     2019 - 2024
Reception                 - Managed reception and room bookings`,
    expect: {name: 'SAM OKAFOR', roles: 1, bullets: 1, sections: ['experience']}
  },
  {
    name: 'no name on the CV',
    cv: `Warehouse Operative

SUMMARY
Hardworking operative with 4 years of experience in picking and packing.

EXPERIENCE
Picker/Packer - Capita Logistics (2020 - 2024)
- Picked 150 orders per shift
- Packed and labelled 400 parcels a day`,
    expect: {name: '', roles: 1, bullets: 2, sections: ['summary', 'experience']}
  },
  {
    name: 'pasted as one flattened line',
    cv: `Jamie Scott jamie.scott@example.com 07700 900123 Leeds LS12 SUMMARY Customer service professional with 6 years of experience in retail and contact centres. EXPERIENCE Customer Service Advisor E.ON 2018 - 2021 Handled 60 calls a day on billing and payment plans Resolved 95% of complaints at first contact Trained four new starters Retail Assistant B&M 2016 - 2018 Served 150 customers per shift Processed deliveries and merchandised stock EDUCATION GCSEs including English and Maths`,
    expect: {name: '', roles: 1, bullets: 0, sections: ['experience', 'education']}
  },
  {
    name: 'expired licence on the CV',
    cv: `Peter Adeyemi
p.adeyemi@example.com
Birmingham B14

PROFESSIONAL EXPERIENCE
Security Officer - Securitas UK (2015 - Present)
- Patrolled 3 sites per shift
- Wrote 200 incident reports a year

LICENCES
SIA licence (expired 2023)`,
    expect: {name: 'Peter Adeyemi', roles: 1, bullets: 2, sections: ['experience', 'education']}
  },
  {
    name: '40-word bullet',
    cv: `Maria Lopez
maria.lopez@example.com
London E1

EXPERIENCE
Hospitality Supervisor - The Riverside Group (2019 - 2024)
- Managed a team of 12 across two bars during events of up to 400 guests, including staffing rotas, stock control, till reconciliation, allergen briefings and daily health and safety checks, while also handling escalated complaints from customers and reporting to the general manager each week on takings and staffing issues`,
    expect: {name: 'Maria Lopez', roles: 1, bullets: 1, sections: ['experience']}
  }
];

const DOC_KEYS = ['cvSummary', 'whyGoodFit', 'coverLetter', 'outreach'];

for (const c of CASES) {
  let health;
  try {
    health = api.analyzeCvHealth(c.cv);
  } catch (e) {
    failures++;
    console.log(`FAIL ${c.name}: review threw — ${e.message}`);
    continue;
  }
  ok(`${c.name}: review score in range`, health.score >= 0 && health.score <= 100, String(health.score));
  check(`${c.name}: dated roles found`, health.stats.roles, c.expect.roles);
  check(`${c.name}: bullets found`, health.stats.bullets, c.expect.bullets);
  for (const s of c.expect.sections) ok(`${c.name}: section "${s}" detected`, health.stats.sections.includes(s), health.stats.sections.join('/'));
  const labels = health.findings.map(f => f.label + ' ' + (f.quote || ''));
  ok(`${c.name}: no undefined/junk in findings`, !/undefined|NaN|\[object/.test(labels.join(' ')));

  const ctx = api.extractCvAndAdvertContext(c.cv, advert, ['stock counts', 'handheld scanners']);
  check(`${c.name}: candidate name`, ctx.candidateName, c.expect.name);

  let drafts;
  try {
    drafts = api.buildDeterministicDrafts('Warehouse Team Leader', 'Weald Trade Supplies', advert, c.cv, '', ['stock counts'], null);
  } catch (e) {
    failures++;
    console.log(`FAIL ${c.name}: document generation threw — ${e.message}`);
    continue;
  }
  for (const key of DOC_KEYS) {
    const text = drafts[key] || '';
    ok(`${c.name}: ${key} generated`, text.length > 200, String(text.length));
    ok(`${c.name}: ${key} has no junk`, !/undefined|NaN|\[object|I have, I have/.test(text));
  }
  const audit = api.auditZeroFabrication(drafts, c.cv, '');
  check(`${c.name}: nothing fabricated`, audit.length, 0);
}

// Specific behaviours the formats above exist to protect.
const expired = CASES.find(c => c.name === 'expired licence on the CV');
const expiredHealth = api.analyzeCvHealth(expired.cv);
ok('expired licence: flagged by the review', expiredHealth.findings.some(f => /expired|passed/i.test(f.label)), expiredHealth.findings.map(f => f.label).join(' | '));
ok('expired licence: cut from the evidence', !/\bsia\b/i.test(api.stripNegatedClaims(expired.cv)));

const longBullet = CASES.find(c => c.name === '40-word bullet');
ok('long bullet: flagged as too long to read', api.analyzeCvHealth(longBullet.cv).findings.some(f => /long enough to be skipped/i.test(f.label)));

const glued = CASES.find(c => c.name === 'pasted as one flattened line');
ok('flattened CV: the review says the line breaks were lost', api.analyzeCvHealth(glued.cv).findings.some(f => /line breaks lost/i.test(f.label)));

console.log(failures ? `\n${failures} check(s) failed` : '\nAll CV format checks passed');
process.exit(failures ? 1 : 0);
