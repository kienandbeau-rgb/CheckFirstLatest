import {readFileSync} from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');
const lines = html.split('\n');

let failures = 0;
function check(name, actual, expected) {
  const ok = Object.is(actual, expected);
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` — got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`}`);
}
function near(name, actual, min, max) {
  const ok = typeof actual === 'number' && actual >= min && actual <= max;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — got ${actual}, expected ${min}..${max}`);
}
function ok(name, condition, detail = '') {
  if (!condition) failures++;
  console.log(`${condition ? 'PASS' : 'FAIL'} ${name}${condition || !detail ? '' : ` — ${detail}`}`);
}

// Load the same inline app script the smoke suite checks, with a small DOM stub.
const start = lines.findIndex(l => l.startsWith('const STORAGE_KEY'));
const end = lines.findIndex(l => l.startsWith('function getActiveKitKind'));
if (start === -1 || end === -1 || end <= start) {
  console.error('FAIL could not locate the app script block');
  process.exit(1);
}
const code = lines.slice(start, end).join('\n');
const vals = {cvText: '', jobTitle: '', companyName: '', exportThemeMode: '', proxyUrl: '', geminiKey: '', extraInfo: ''};
const store = {};
const sandbox = {
  console, Date, Math, JSON, URL, URLSearchParams, TextEncoder, TextDecoder, setTimeout, clearTimeout, structuredClone,
  document: {
    getElementById: id => ({value: vals[id] ?? '', style: {}, checked: false, textContent: '', innerHTML: '', className: '', classList: {add() {}, remove() {}, contains: () => false, toggle() {}}, addEventListener() {}, querySelectorAll: () => []}),
    querySelector: () => null,
    body: {classList: {add() {}, remove() {}}},
    addEventListener() {},
    createElement: () => ({style: {}})
  },
  localStorage: {getItem: k => store[k] ?? null, setItem: (k, v) => {store[k] = v;}, removeItem: k => {delete store[k];}},
  sessionStorage: {getItem: () => null, setItem() {}, removeItem() {}},
  location: {protocol: 'file:', hash: '', pathname: '/', search: ''},
  navigator: {clipboard: {writeText: async () => {}}, language: 'en-GB'},
  window: {},
  alert() {}, confirm() {},
  fetch: async () => { throw new Error('no network in doc quality run'); },
  Blob: class {}, Response: class {}, DecompressionStream: class {}
};
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(code + `
globalThis.__doc = {buildDeterministicDrafts, buildInterviewPrep, formatSingleDocumentHtml, sanitizeDocText, normalizeProse, cleanPastedAdvert, analyzeDeterministic, inferSkillsFromExperience, cfAdvertFacts, extractCvAndAdvertContext, buildDocumentCss, DEFAULT_CV_THEME, SAMPLE_DATA};
`, sandbox, {timeout: 30000});

const api = sandbox.__doc;
const S = api.SAMPLE_DATA;

const constraints = {noDrive: true, noCar: true, transit: true, noCscs: true, noSia: false, noDbs: false, noWeekends: true, minPay: '12.50', shiftPreset: 'daytime', shiftStart: '08:00', shiftEnd: '18:00'};

const careCv = `Jordan Blake — Care Assistant (Leeds, West Yorkshire)
Right to work in the UK. Available for days, nights and weekends.

SUMMARY
Compassionate care assistant with 3 years of experience supporting older people with dementia in residential settings.

EXPERIENCE
Care Assistant · Meadow Lodge Care Home (2021–2024)
- Supported 12 residents with personal care, dressing and mobility, respecting dignity at all times.
- Assisted with medication prompts and kept accurate daily records in line with care plans.
- Worked with nurses and families to report changes in condition promptly.
- Completed food hygiene, safeguarding and moving and handling training.

EDUCATION & TRAINING
Level 2 Health and Social Care · Enhanced DBS on the update service.`;

const careAdvert = `Night Care Assistant
Bramley House Care Home — Leeds LS12
£13.20 per hour, 36 hours per week, nights 20:00-08:00

We are looking for a warm and reliable Night Care Assistant to join our 42-bed residential home.

Key duties:
- Provide personal care and support residents with dignity and respect
- Complete night checks and accurate written records
- Administer medication following care plans
- Support residents living with dementia and their families

Requirements:
- Experience in a care setting essential
- Enhanced DBS required
- NVQ Level 3 Health and Social Care desirable
- Weekend rota includes alternate weekends`;

const officeCv = `Sam Okafor — Office Administrator (Norwich, Norfolk)
sam.okafor@example.com · 07700 900123
Right to work in the UK. Available immediately.

SUMMARY
Organised administrator with 5 years of experience in records, bookings and customer enquiries.

EXPERIENCE
Office Administrator · Norse Community Services (2019–2024)
- Managed reception, post and room bookings for a busy community office.
- Kept accurate records and updated spreadsheets for weekly reporting.
- Answered phone and email enquiries and resolved complaints calmly.
- Ordered supplies and reconciled invoices against purchase orders.

EDUCATION & TRAINING
Level 3 Diploma in Business Administration · GCSEs including English and Maths.`;

const officeAdvert = `Office Administrator
Norfolk Housing Partnership — Norwich NR1 3AB
£24,000 per annum, 37 hours per week, Monday to Friday 09:00-17:00

Key duties:
- Manage reception, post and room bookings
- Maintain accurate records and weekly spreadsheets
- Handle customer enquiries and complaints by phone and email
- Reconcile invoices and order office supplies

Requirements:
- Experience in an office administration role essential
- Full UK driving licence and own car required for site visits
- NVQ Level 3 in Business Administration desirable`;

function generate(title, company, advert, cv, extra) {
  const clean = api.cleanPastedAdvert(advert);
  const det = api.analyzeDeterministic(clean, cv, extra, constraints);
  const drafts = api.buildDeterministicDrafts(title, company, clean, cv, extra, det.proven, null, {missing: det.missing, blockers: det.findings.filter(f => f.level === 'red').map(f => f.label)});
  drafts.interviewPrep = api.buildInterviewPrep(title, company, clean, cv, det.proven);
  return {drafts, det, clean};
}

const sample = generate('Stores & Customer Counter Assistant', 'Weald Trade Supplies', S.advertText, S.cvText, S.extraInfo);
const care = generate('Night Care Assistant', 'Bramley House Care Home', careAdvert, careCv, 'Right to work in the UK · Available for nights and weekends · Commute from Leeds city centre by bus');
const office = generate('Office Administrator', 'Norfolk Housing Partnership', officeAdvert, officeCv, 'Right to work in the UK · Available immediately · Commute by bus, I do not drive');

const docs = [sample, care, office];
const texts = docs.map(d => `${d.drafts.cvSummary}\n${d.drafts.whyGoodFit}\n${d.drafts.coverLetter}`);
const proseOnly = (t) => String(t || '').split(/\n(?:Yours (?:sincerely|faithfully),?)/i)[0]
  .split(/\n/).filter(l => !/^\d{1,2}\s+\w+\s+\d{4}$/.test(l.trim()) && !/^Dear\s/i.test(l.trim()) && !/^RE:\s/i.test(l.trim())).join('\n');
const sentences = (t) => api.sanitizeDocText(proseOnly(t)).replace(/\n+/g, ' ').split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(s => s.length > 12);
const normSentence = (s) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

// --- the defects the plan called out ---
ok('no "experience of practical experience"', !texts.some(t => /experience of practical experience/i.test(t)));
ok('no credential framed as a skill', !texts.some(t => /confident with (?:an? )?[\w\s]*dbs/i.test(t)));
ok('no semicolons in documents', !texts.some(t => t.includes(';')));
ok('no em or en dashes', !texts.some(t => /[—–]/.test(t)));
ok('no title-cased skill label after "in"', !texts.some(t => /\bin (?:Customer service|Stock control|Order picking|Warehouse and stores|Manual handling|Data entry)\b/.test(t)));
ok('no "your organisation" when employer named', !docs.slice(0, 3).some((d, i) => [sample, care, office][i].drafts.whyGoodFit.includes('your organisation')));
ok('role ampersand preserved', /Stores & Despatch Assistant/.test(sample.drafts.cvSummary));
ok('no double spaces', !texts.some(t => /  +/.test(t)));
ok('no duplicated adjacent words', !texts.some(t => /\b(\w+)\s+\1\b/i.test(t)));
ok('no gap between "me," and "I" splice', !texts.some(t => /\bme, I\b/.test(t)));
ok('no duplicated gap requirement', !texts.some(t => /(driving licence)(?: and [a-z ]*)? and a driving licence/i.test(t)));
ok('no broken "That I ..." fragment', !texts.some(t => /\.\s+That I\b/.test(t)));
ok('no orphaned imperative after a full stop', !texts.some(t => /\.\s+(?:Take|Make|Use|Keep|Get|Ensure|Provide|Complete|Administer)\s+[a-z]/.test(t)));

// --- sentence mechanics ---
for (const [i, name] of ['sample', 'care', 'office'].entries()) {
  const doc = docs[i].drafts;
  const sents = sentences(`${doc.whyGoodFit} ${doc.coverLetter}`);
  const lengths = sents.map(s => s.split(/\s+/).length);
  ok(`${name}: no sentence over 32 words`, Math.max(...lengths) <= 32, `max ${Math.max(...lengths)}`);
  near(`${name}: average sentence length`, Number((lengths.reduce((a, b) => a + b, 0) / lengths.length).toFixed(1)), 12, 24);
  ok(`${name}: no sentence starts lowercase`, sents.every(s => /^[A-Z0-9"'“‘(£]/.test(s)), sents.find(s => !/^[A-Z0-9"'“‘(£]/.test(s)) || '');
  ok(`${name}: no document sentence duplicated inside itself`, (() => {
    const seen = new Set();
    for (const s of sents) { const k = normSentence(s); if (seen.has(k)) return false; seen.add(k); }
    return true;
  })());
  let iRunParagraph = '';
  ok(`${name}: no run of four "I" sentences`, doc.whyGoodFit.split(/\n\s*\n/).every(par => {
    const parts = par.split(/(?<=[.!?])\s+/).filter(Boolean);
    let run = 0;
    for (const s of parts) { run = /^I\b/.test(s.trim()) ? run + 1 : 0; if (run >= 4) { iRunParagraph = par; return false; } }
    return true;
  }), iRunParagraph.slice(0, 260));
  ok(`${name}: every sentence ends with punctuation`, sents.every(s => /[.!?]$/.test(s)));
}

// --- shape and budgets ---
for (const [i, name] of ['sample', 'care', 'office'].entries()) {
  const d = docs[i].drafts;
  const statement = d.whyGoodFit.split(/\s+/).filter(Boolean).length;
  const letter = d.coverLetter.split(/\s+/).filter(Boolean).length;
  near(`${name}: supporting statement words`, statement, 520, 800);
  near(`${name}: cover letter words`, letter, 430, 560);
  ok(`${name}: statement has 5+ paragraphs`, d.whyGoodFit.split(/\n\s*\n/).length >= 5);
  const stParas = d.whyGoodFit.split(/\n\s*\n/).filter(Boolean);
  ok(`${name}: statement paragraphs are 40+ words`, stParas.every(p => p.trim().split(/\s+/).length >= 40), stParas.map(p => p.trim().split(/\s+/).length).join(','));
  ok(`${name}: statement paragraphs hold 2+ sentences`, stParas.every(p => (p.match(/[.!?](?=\s|$)/g) || []).length >= 2), stParas.map(p => (p.match(/[.!?](?=\s|$)/g) || []).length).join(','));
  const clParas = d.coverLetter.split(/\n\s*\n/).filter(Boolean).filter(p => !/^(?:\d{1,2}\s+\w+\s+\d{4}|Dear |RE: |Yours )/i.test(p.trim()));
  ok(`${name}: letter paragraphs hold 2+ sentences`, clParas.every(p => (p.match(/[.!?](?=\s|$)/g) || []).length >= 2), clParas.map(p => (p.match(/[.!?](?=\s|$)/g) || []).length).join(','));
  ok(`${name}: letter paragraphs are 30+ words`, clParas.every(p => p.trim().split(/\s+/).length >= 30), clParas.map(p => p.trim().split(/\s+/).length).join(','));
  ok(`${name}: letter has date, salutation, RE, closing, signature`, /^\d{1,2}\s+\w+\s+\d{4}/.test(d.coverLetter) && /Dear Hiring Manager,/.test(d.coverLetter) && /^RE: Application for /m.test(d.coverLetter) && /Yours sincerely,/.test(d.coverLetter));
  ok(`${name}: letter names the employer`, d.coverLetter.includes(['Weald Trade Supplies', 'Bramley House Care Home', 'Norfolk Housing Partnership'][i]));
  ok(`${name}: CV has profile, skills, work experience, education`, /PERSONAL PROFILE/.test(d.cvSummary) && /KEY SKILLS/.test(d.cvSummary) && /WORK EXPERIENCE/.test(d.cvSummary) && /EDUCATION & TRAINING/.test(d.cvSummary));
  ok(`${name}: no placeholder name used`, !/\[Your Name\]/.test(d.coverLetter));
}

// --- advert facts used ---
ok('sample: advert hours/rota referenced', /Monday to Friday/.test(sample.drafts.whyGoodFit + sample.drafts.coverLetter) && /08:30/.test(sample.drafts.whyGoodFit + sample.drafts.coverLetter));
ok('care: night shift referenced', /night/i.test(care.drafts.whyGoodFit + care.drafts.coverLetter) && /20:00/.test(care.drafts.whyGoodFit + care.drafts.coverLetter));
ok('care: weekend rota referenced', /weekend/i.test(care.drafts.whyGoodFit + care.drafts.coverLetter));
ok('office: non-driver does not claim a licence', !/I hold a (?:full |clean )?(?:UK )?driving licence/i.test(office.drafts.whyGoodFit + office.drafts.coverLetter));
ok('office: honest gap line about the licence or car', /(?:driving licence|car of my own)[^.]{0,80}(?:do not have|do not hold)/i.test(office.drafts.whyGoodFit));
ok('care: honest gap line about the NVQ', /NVQ[^.]{0,80}(?:do not have|do not hold)/i.test(care.drafts.whyGoodFit));

// --- no fabrication ---
for (const [i, name] of ['sample', 'care', 'office'].entries()) {
  const d = docs[i].drafts;
  const source = [S.cvText, careCv, officeCv][i] + '\n' + [S.advertText, careAdvert, officeAdvert][i];
  const thisYear = String(new Date().getFullYear());
  const years = new Set((d.cvSummary + d.whyGoodFit + d.coverLetter).match(/\b(?:19|20)\d{2}\b/g) || []);
  const invented = [...years].filter(y => y !== thisYear && !source.includes(y));
  ok(`${name}: no invented years`, invented.length === 0, invented.join(', '));
  const credClaim = /\b(?:I hold|I have)\b[^.]{0,40}\b(?:CSCS|SIA|forklift|HGV)\b/i.test(d.whyGoodFit + d.coverLetter);
  const credInCv = /\b(?:CSCS|SIA|forklift|HGV)\b/i.test([S.cvText, careCv, officeCv][i]);
  ok(`${name}: no unheld licence claimed`, !credClaim || credInCv);
}

// --- variety across applications ---
const paragraphKey = (p) => normSentence(p);
const sharedParagraphs = (() => {
  const a = new Set(sample.drafts.whyGoodFit.split(/\n\s*\n/).map(paragraphKey));
  return care.drafts.whyGoodFit.split(/\n\s*\n/).map(paragraphKey).filter(p => a.has(p));
})();
ok('two different jobs share at most two identical paragraphs', sharedParagraphs.length <= 2, `${sharedParagraphs.length} shared`);

const overlap = (() => {
  const setA = new Set(sentences(sample.drafts.whyGoodFit).map(normSentence));
  const b = sentences(sample.drafts.coverLetter).map(normSentence);
  return b.filter(s => setA.has(s)).length / Math.max(1, b.length);
})();
ok('cross-document sentence overlap at most 5%', overlap <= 0.05, `${(overlap * 100).toFixed(1)}%`);

// --- document HTML ---
vals.cvText = S.cvText;
vals.jobTitle = 'Stores & Customer Counter Assistant';
vals.companyName = 'Weald Trade Supplies';
const cvHtml = api.formatSingleDocumentHtml('cv', sample.drafts.cvSummary);
ok('CV html has title, section heads and role blocks', /doc-title/.test(cvHtml) && (cvHtml.match(/sec-head/g) || []).length >= 4 && (cvHtml.match(/role-head/g) || []).length >= 2);
ok('CV html has no empty paragraphs', !/<p[^>]*>\s*<\/p>/.test(cvHtml));

vals.cvText = officeCv;
vals.jobTitle = 'Office Administrator';
vals.companyName = 'Norfolk Housing Partnership';
const officeHtml = api.formatSingleDocumentHtml('cv', office.drafts.cvSummary);
ok('CV html shows the candidate contact exactly once', (officeHtml.match(/sam\.okafor@example\.com/g) || []).length === 1);

const css = api.buildDocumentCss(api.DEFAULT_CV_THEME, 'body');
ok('document CSS sets A4-safe line height', /line-height:\s*1\.42/.test(css));
ok('document CSS sets orphan/widow control', /orphans:\s*2/.test(css) && /widows:\s*2/.test(css));
ok('document CSS keeps headings with content', /break-after:\s*avoid/.test(css));
ok('document CSS styles the contact line', /\.doc-contact/.test(css));

// --- inferred ATS keywords: duties the CV describes without naming the skill ---
const inferCv = `Sam Okafor\nGarden Centre Assistant, 2021 to 2024\n- Operated the till, handled floats and completed end-of-day banking\n- Replenished shelves and counted stock every Friday`;
const inferAdvert = 'Requirements: cash handling and stock control. Serving customers on a busy checkout is essential. An enhanced DBS check is required.';
const inferDet = api.analyzeDeterministic(inferAdvert, inferCv, '', constraints);
ok('inference: duty-based skill detected', (inferDet.inferred || []).some(x => x.label === 'cash handling'));
ok('inference: inference quotes the CV line', /till/i.test((inferDet.inferred || []).find(x => x.label === 'cash handling')?.evidence || ''));
ok('inference: inferred skill is not also listed as missing', !(inferDet.missing || []).some(s => /cash/i.test(s)));
ok('inference: credentials never inferred', !(inferDet.inferred || []).some(x => /dbs|cscs|licen|first aid/i.test(x.label)));
const inferDrafts = api.buildDeterministicDrafts('Garden Centre Assistant', 'Willow Garden Centre', inferAdvert, inferCv, '', inferDet.proven, null, {missing: inferDet.missing, blockers: [], inferred: inferDet.inferred});
ok('inference: keyword written into the CV', /cash handling/i.test(inferDrafts.cvSummary));
ok('inference: keyword written into the statement', /cash handling/i.test(inferDrafts.whyGoodFit));
ok('inference: keyword written into the letter', /cash handling/i.test(inferDrafts.coverLetter));
const inferAll = `${inferDrafts.cvSummary} ${inferDrafts.whyGoodFit} ${inferDrafts.coverLetter}`;
// Naming a check the advert asks for is fine when the sentence says it is not held (the honest gap
// line). What must never appear is a sentence that claims it.
const inferClaims = inferAll.split(/(?<=[.!?])\s+/).filter(s => /dbs|cscs|\bsia\b|driving licen/i.test(s) && !/\b(?:do not|don't|does not|no|not)\b/i.test(s));
ok('inference: no licence or check claimed in the documents', inferClaims.length === 0, inferClaims[0] || '');
ok('inference: documents stay dash and semicolon free', !/[\u2013\u2014;]/.test(`${inferDrafts.cvSummary} ${inferDrafts.whyGoodFit} ${inferDrafts.coverLetter}`));

// --- interview prep still grounded ---
ok('interview prep names the role', /INTERVIEW PREP/i.test(care.drafts.interviewPrep) && /Night Care Assistant/.test(care.drafts.interviewPrep));
ok('interview prep quotes no invented figures', !/\b(?:1[3-9]|2[0-9]|[3-9]\d)\s+years\b/.test(care.drafts.interviewPrep));

if (failures) {
  console.error(`\n${failures} document quality check(s) failed`);
  process.exit(1);
}
console.log('\nAll document quality checks passed');
