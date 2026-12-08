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
globalThis.__doc = {buildDeterministicDrafts, buildInterviewPrep, formatSingleDocumentHtml, sanitizeDocText, normalizeProse, cleanPastedAdvert, analyzeDeterministic, inferSkillsFromExperience, cfAdvertFacts, extractCvAndAdvertContext, buildDocumentCss, DEFAULT_CV_THEME, SAMPLE_DATA, analyzeCvHealth, buildImprovedCv, tidyCvLine, buildPivotSuggestions, pivotAdvertGaps, heldTicketsSentence, UK_TICKETS, SKILL_BANK, auditZeroFabrication, cfBulletClause, splitOrgAndPlace, buildCompareModel, cleanJobLocationText, jobClosingState, tidyDocPunctuation, stripNegatedClaims, cleanJobSalaryText, cleanJobTypeText, stripRelayArtefacts, cleanJobDateText};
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

// --- CV health check: reviews the CV on its own, no advert involved ---
const weakCv = `my cv
I was responsible for loading vans and helping customers.
• Duties included: stock.
• I helped with date checks.
References available on request.`;
const weakReview = api.analyzeCvHealth(weakCv);
ok('cv health: missing email is a red finding', weakReview.findings.some(f => f.level === 'red' && /email/i.test(f.label)));
ok('cv health: missing phone is a red finding', weakReview.findings.some(f => f.level === 'red' && /phone/i.test(f.label)));
ok('cv health: weak bullet openings are flagged', weakReview.findings.some(f => /open weakly/i.test(f.label)));
ok('cv health: references line is flagged', weakReview.findings.some(f => /References available/i.test(f.label)));
ok('cv health: a poor CV scores below 60', weakReview.score < 60, String(weakReview.score));
ok('cv health: every finding carries a fix', weakReview.findings.every(f => f.fix && f.fix.length > 10));
ok('cv health: empty CV is reported honestly', api.analyzeCvHealth('').score === 0);

const strongCv = `Jordan Blake
Leeds, West Yorkshire, LS1 4AP · 07700 900123 · jordan.blake@example.com

PROFILE
Customer service advisor with three years on a busy council contact line and a further three years on a trade counter. Calm with complaints, accurate with records, and quick to learn a new system.

KEY SKILLS
- Customer service: handled 40 to 60 calls a day, resolving queries at the first point of contact.
- Complaint handling: owned escalations to resolution and wrote up the outcome for the case log.
- Stock control: counted 120 product lines weekly and reconciled deliveries against the paperwork.
- Cash handling: balanced tills holding 500 pounds at close and prepared the banking.
- Training: trained 4 new starters on the phone system and the refunds procedure.
- IT: Microsoft 365, Excel records, and a customer relationship database.

EXPERIENCE
Customer Service Advisor · Aire Valley Council | 2022 - 2025
- Handled 40 to 60 inbound calls a day on housing repairs, resolving most at first contact.
- Logged every contact accurately and passed 15 weekly cases to the right team with the notes complete.
- Talked frustrated callers through the process step by step and followed up until the job was booked.
- Trained 4 new starters and wrote the one-page refunds guide they still use.

Trade Counter Assistant · Kirkgate Supplies | 2019 - 2022
- Served 80 trade customers a week at the counter and on the phone.
- Counted 120 product lines weekly, checked dates, and kept the stock file accurate.
- Balanced tills holding 500 pounds at close and prepared the banking.

EDUCATION AND TRAINING
BA (Hons) Business Studies · Leeds Beckett University | 2016 - 2019
Level 2 Food Safety in Catering · 2021`;
const strongReview = api.analyzeCvHealth(strongCv);
ok('cv health: a strong CV has no red findings', strongReview.findings.every(f => f.level !== 'red'), strongReview.findings.filter(f => f.level === 'red').map(f => f.label).join('; '));
ok('cv health: a strong CV scores 80 or more', strongReview.score >= 80, String(strongReview.score));
ok('cv health: numeric evidence is recognised', strongReview.findings.some(f => f.level === 'green' && /number/i.test(f.label)));
ok('cv health: dated roles and bullets are counted', strongReview.stats.roles === 2 && strongReview.stats.bullets >= 8, `${strongReview.stats.roles} roles, ${strongReview.stats.bullets} bullets`);

// --- CV rebuild: tightens the candidate's own wording, never adds facts ---
const messyCv = `Sam Okafor
Leeds, West Yorkshire, LS1 4AP | 07700 900123 | sam.okafor@example.com

EXPERIENCE
Shop Operations · Valley Supplies Ltd | 2013 - 2018
• I was responsible for loading transport vans.
• Loading transport vans.
• Duties included: date checks and temperature records.
References available on request.

EDUCATION
GCSEs: 8 at grades A* - C`;
const rebuilt = api.buildImprovedCv(messyCv);
ok('cv rebuild: keeps the name line first', /^Sam Okafor/.test(rebuilt.text));
ok('cv rebuild: strips first-person framing', /^- Loading transport vans\.?$/m.test(rebuilt.text), rebuilt.text);
ok('cv rebuild: removes the duplicate bullet', (rebuilt.text.match(/loading transport vans/gi) || []).length === 1);
ok('cv rebuild: removes the duties-included framing', /^- Date checks and temperature records\.?$/m.test(rebuilt.text));
ok('cv rebuild: drops the references line', !/references/i.test(rebuilt.text));
ok('cv rebuild: keeps role dates and employer', /2013 to 2018/.test(rebuilt.text) && /Valley Supplies Ltd/.test(rebuilt.text));
ok('cv rebuild: reports what it changed', rebuilt.changes.improved >= 2 && rebuilt.changes.removed >= 2, JSON.stringify(rebuilt.changes));
const nums = s => (s.match(/\b\d+\b/g) || []).sort().join(',');
ok('cv rebuild: invents no numbers', nums(rebuilt.text).split(',').every(n => nums(messyCv).split(',').includes(n)));
ok('cv rebuild: invents no years', (rebuilt.text.match(/\b(?:19|20)\d{2}\b/g) || []).every(y => messyCv.includes(y)));
ok('cv rebuild: never grows the document', rebuilt.text.split(/\s+/).length <= messyCv.split(/\s+/).length);
ok('cv rebuild: empty bullet residue is dropped', api.tidyCvLine('• • •').text === '');
ok('cv rebuild: common misspellings are corrected', api.tidyCvLine('- protyping and testing').text === 'Prototyping and testing');
ok('cv rebuild: headings are only emitted when the section exists', !/ADDITIONAL INFORMATION/.test(api.buildImprovedCv('Sam Lee\nEXPERIENCE\nShop Assistant | 2020 - 2021').text));

// --- outreach emails: plain, short, evidence-led, never inventing ---
const outreach = sample.drafts.outreach || '';
const firstEmail = outreach.split(/Follow-up email/i)[0];
ok('outreach: starts with a subject line for the role', /^Subject:\s*Application/i.test(outreach.trim()));
ok('outreach: includes a follow-up with its own subject', /Follow-up email/i.test(outreach) && /Subject:\s*Following up/i.test(outreach));
ok('outreach: first email stays under 90 words', firstEmail.split(/\s+/).filter(Boolean).length <= 90, String(firstEmail.split(/\s+/).filter(Boolean).length));
ok('outreach: asks for a conversation', /short conversation|any questions/i.test(firstEmail));
ok('outreach: greeting and sign-off present', /Hello,/.test(firstEmail) && /Thank you for your time/.test(firstEmail));
ok('outreach: no recruitment buzzwords', !/\b(?:passionate|thrilled|excited|dynamic|go-getter|perfect fit|dream job|delighted)\b/i.test(outreach));
ok('outreach: dash and semicolon free', !/[\u2013\u2014;]/.test(outreach));
ok('outreach: invents no years', (outreach.match(/\b(?:19|20)\d{2}\b/g) || []).every(y => S.cvText.includes(y) || S.advertText.includes(y)));
ok('outreach: claims no unheld licence', !/driving\s+licen[cs]e/i.test(outreach) || /driving\s+licen[cs]e/i.test(S.cvText));
ok('outreach: renders as its own document', /Subject:/.test(api.formatSingleDocumentHtml('outreach', outreach)));

// --- pivot suggestions: only roles the skill bank/career ladders already define ---
const officePivot = api.buildPivotSuggestions(officeCv);
const carePivot = api.buildPivotSuggestions(careCv);
const bankRoles = new Set(api.SKILL_BANK.flatMap(s => s.roles || []));
ok('pivot: an office CV gets role suggestions', officePivot.adjacent.length + officePivot.oneStep.length > 0);
ok('pivot: a care CV gets role suggestions', carePivot.adjacent.length + carePivot.oneStep.length > 0);
ok('pivot: every suggested role comes from the skill bank', [...officePivot.adjacent, ...officePivot.oneStep, ...carePivot.adjacent, ...carePivot.oneStep].every(r => bankRoles.has(r.role)));
ok('pivot: adjacent roles cite at least two proven skills', [...officePivot.adjacent, ...carePivot.adjacent].every(r => r.why.split(',').length >= 2));
ok('pivot: no suggestions without a CV', api.buildPivotSuggestions('').adjacent.length === 0 && api.buildPivotSuggestions('').oneStep.length === 0);
ok('pivot: next-step roles are real ladder titles', officePivot.nextStep.concat(carePivot.nextStep).every(r => /^[A-Z]/.test(r.role)));
const bankLabels = new Set(api.SKILL_BANK.map(s => s.label));
const allPivotItems = [officePivot, carePivot].flatMap(p => [...p.adjacent, ...p.oneStep, ...p.nextStep]);
ok('pivot: gaps are named only from the skill bank', allPivotItems.every(r => Array.isArray(r.missing) && r.missing.every(m => bankLabels.has(m))));
ok('pivot: a role never lists a proven skill as a gap', [...officePivot.adjacent, ...officePivot.oneStep, ...carePivot.adjacent, ...carePivot.oneStep].every(r => r.missing.every(m => !r.why.split(', ').includes(m))));
ok('pivot: gaps are capped at three per role', allPivotItems.every(r => r.missing.length <= 3));

// --- advert gaps: counts only what the retrieved adverts actually repeated ---
const gapCv = 'Warehouse Operative. Customer service, stock control and a full UK driving licence.';
const gapJobs = [
  { title: 'Warehouse Operative', company: 'A Ltd', description: 'Driving licence required. Forklift licence essential. '.repeat(4) },
  { title: 'Warehouse Operative', company: 'B Ltd', description: 'Forklift licence needed. Own transport helpful. '.repeat(4) },
];
const gapResult = api.pivotAdvertGaps(gapCv, gapJobs);
ok('advert gaps: ignores a requirement the CV already shows', !gapResult.gaps.some(g => /driving licence/i.test(g.label)));
ok('advert gaps: names a requirement both adverts repeat', gapResult.gaps.some(g => /forklift/i.test(g.label) && g.n === 2));
ok('advert gaps: needs at least two adverts before naming anything', api.pivotAdvertGaps(gapCv, gapJobs.slice(0, 1)).gaps.length === 0);
ok('advert gaps: ignores adverts with no usable text', api.pivotAdvertGaps(gapCv, [{ title: 'Warehouse Operative' }]).checked === 0);
ok('advert gaps: no jobs means no claims', api.pivotAdvertGaps(gapCv, []).checked === 0 && api.pivotAdvertGaps(gapCv, []).gaps.length === 0);
const licenceJobs = [
  { title: 'Driver', description: 'Full UK driving licence required. '.repeat(4) },
  { title: 'Driver', description: 'Full UK driving licence needed. '.repeat(4) },
  { title: 'Driver', description: 'Clean UK driving licence required. '.repeat(4) },
];
const licenceGaps = api.pivotAdvertGaps('Warehouse Operative with customer service experience.', licenceJobs);
ok('advert gaps: one requirement is reported once, not once per ticket', licenceGaps.gaps.filter(g => /licence/i.test(g.label)).length === 1);
ok('advert gaps: the merged label is the one the adverts used', licenceGaps.gaps.find(g => /licence/i.test(g.label))?.label === 'Full UK driving licence');

// --- qualifications the CV never mentions: asked once, never assumed ---
const ticket = id => api.UK_TICKETS.find(t => t.id === id);
ok('tickets: GCSE maths and English is recognised', ticket('gcse-maths-english').re.test('GCSEs including English and Maths'));
ok('tickets: driving licence is recognised', ticket('driving-licence').re.test('Full UK driving licence held since 2015'));
ok('tickets: CSCS does not match unrelated text', !ticket('cscs').re.test('customer service advisor with stock experience'));
ok('tickets: nothing is claimed before the user answers', api.heldTicketsSentence() === '');

// --- glued paste: sections are rebuilt, and no rebuild download is offered ---
const gluedCv = `Sam Okafor Leeds, West Yorkshire, LS1 4AP 07700 900123 sam.okafor@example.com PROFILE I am a reliable local worker with several years of experience across warehouse work, stock control and busy retail operations. KEY SKILLS Stock control Tracking stock in and out and keeping accurate levels and records. Customer service Advising customers and resolving queries by phone, email and in person. EXPERIENCE Warehouse Operative Valley Supplies Ltd, Leeds 2023 - 2025 Worked on goods in, order picking, packing and stock checks. EDUCATION BA (Hons) Business Studies Leeds Beckett University 2020 - 2023`;
const gluedReview = api.analyzeCvHealth(gluedCv);
ok('cv health: glued text is reported as a paste problem', gluedReview.findings.some(f => /one block/i.test(f.label)));
ok('cv health: glued text still finds its sections', gluedReview.stats.sections.includes('experience') && gluedReview.stats.roles === 1, JSON.stringify(gluedReview.stats));
ok('cv health: glued text is not blamed for missing sections', !gluedReview.findings.some(f => /No experience section|No profile or summary|No key skills/i.test(f.label)));
ok('cv rebuild: flags glued input so no mangled download is offered', api.buildImprovedCv(gluedCv).glued === true);
ok('cv rebuild: normal line-broken input is not flagged', api.buildImprovedCv(messyCv).glued === false);

// --- interview prep still grounded ---
ok('interview prep names the role', /INTERVIEW PREP/i.test(care.drafts.interviewPrep) && /Night Care Assistant/.test(care.drafts.interviewPrep));
ok('interview prep quotes no invented figures', !/\b(?:1[3-9]|2[0-9]|[3-9]\d)\s+years\b/.test(care.drafts.interviewPrep));

// --- a CV that denies a licence must never have it claimed back ---
const guardCv = `Darren Pike \u2014 Labourer (Manchester)
07700 900125 \u00b7 darren.pike@example.com
CSCS card (valid to 2028). Right to work in the UK. Full UK driving licence.

EXPERIENCE
Groundworker \u00b7 Keltbray (2020\u20132025)
- Dug trenches, laid drainage and prepared sub-base for concrete pours.
- Operated a dumper and a compaction plate.
- Kept plant and tools maintained and reported defects.`;

const guardAdvert = `Security Officer
Northern Guarding Ltd \u2014 Manchester M1
\u00a314.00 per hour, 48 hours per week, nights and weekends

We are recruiting SIA licensed Security Officers for a city centre site.

Duties:
- Patrol the building and log incidents
- Control access at the reception desk
- Respond to alarms and liaise with the police

Requirements:
- Valid SIA door supervisor licence essential`;

const guard = generate('Security Officer', 'Northern Guarding Ltd', guardAdvert, guardCv, 'Right to work in the UK \u00b7 CSCS card, no SIA licence');
const guardText = `${guard.drafts.cvSummary}\n${guard.drafts.whyGoodFit}\n${guard.drafts.coverLetter}`;
ok('licence: a denied SIA is never claimed as experience', !/hands-on experience in SIA|experience in SIA/i.test(guardText));
ok('licence: never listed among skills to bring', !/I would bring (?:an )?SIA\b|I have (?:hands-on )?experience in (?:an )?SIA/i.test(guardText));
ok('licence: the gap is stated plainly instead', /(?:do not hold|do not have)/i.test(guardText));
ok('licence: a credential line is never read as a job title', !/worked as ([^.]{0,80})\./i.test(guardText) || !/(?:licence|card|cscs|sia|dbs)/i.test((guardText.match(/worked as ([^.]{0,80})\./i) || ['', ''])[1]));
ok('licence: zero-fabrication audit passes', api.auditZeroFabrication(guard.drafts, guardCv, 'CSCS card, no SIA licence').length === 0);

// --- bullet and duty grammar hold across every fixture ---
const allDocText = [...docs, guard].map(d => `${d.drafts.cvSummary}\n${d.drafts.whyGoodFit}\n${d.drafts.coverLetter}`).join('\n');
ok('grammar: no bare gerund after "I"', !/\bI (?:picking|packing|using|serving|stocking|cleaning|loading|restocking)\b/i.test(allDocText));
ok('grammar: a noun phrase is not forced into "I have"', !/\bI have (?:also )?(?:stock checks|cycle counts|deliveries)\b/i.test(allDocText));
ok('grammar: duty verbs are not used as nouns', !/\b(?:covers|built around|asks for) (?:respond|control|patrol|liaise|serve|greet)\b/i.test(allDocText));
ok('grammar: no sentence starts with a lowercase letter', !/(?:^|\n)[a-z]/.test([...docs, guard].map(d => d.drafts.coverLetter).join('\n')));
ok('bullet frames: a gerund keeps its verb', api.cfBulletClause('picking and packing orders', 'have'), 'I have been picking and packing orders');
ok('bullet frames: a noun phrase gets a verb', api.cfBulletClause('stock checks and cycle counts', 'also'), 'I covered stock checks and cycle counts');
ok('bullet frames: a past-tense bullet is left alone', api.cfBulletClause('Served customers on the till', 'also'), 'I served customers on the till');

// --- document HTML: escaping and an unknown kind must never produce a blank file ---
{
  const injected = 'Hello <script>alert(1)</script> and <img src=x onerror=alert(2)> there.\n\nSecond paragraph.';
  for (const kind of ['cv', 'letter', 'why', 'prep', 'outreach']) {
    const h = api.formatSingleDocumentHtml(kind, injected);
    ok(`html ${kind}: script payload escaped`, !/<\s*(?:script|img|iframe)\b/i.test(h), h.slice(0, 80));
    ok(`html ${kind}: payload text still present`, /Hello/.test(h) && h.length > 400);
  }
  const unknown = api.formatSingleDocumentHtml('bogus-kind', 'Some text here.\n\nAnother line.');
  ok('html: an unknown kind still renders the text', /Some text here/.test(unknown) && unknown.length > 200, `${unknown.length} chars`);
}

// --- outreach proof line keeps its grammar ---
{
  const messyDoc = 'JAMIE O\'ROURKE\nLeeds, LS9\n07700 900128\nEXPERIENCE\nWarehouse Operative - ASOS, Barnsley 2019 - present\n  * picking and packing orders to target\n  * stock checks and cycle counts\nEDUCATION\nGCSE Maths C, English C';
  const shopAdv = 'Warehouse Picker\nASOS — Barnsley S71\n£12.40 per hour\nPicking and packing customer orders using handheld scanners. Stock checks.\nMust have experience in a warehouse.';
  const shop = generate('Warehouse Picker', 'ASOS', shopAdv, messyDoc, 'Right to work in the UK');
  ok('outreach: a noun-phrase bullet gets a verb', !/I have stock checks/i.test(shop.drafts.outreach), (shop.drafts.outreach.match(/I have [^.]{0,40}/i) || [''])[0]);
  ok('outreach: no fabrication introduced', api.auditZeroFabrication(shop.drafts, messyDoc, '').length === 0);
}

// --- naming the job is not claiming its licence ---
{
  const fakeDrafts = {cvSummary: '', whyGoodFit: '', coverLetter: 'I am applying for the HGV Class 2 Driver role at Bidfood. I have worked on building sites for five years.', outreach: 'Subject: Application - HGV Class 2 Driver, Bidfood'};
  ok('audit: a job title is not a licence claim', api.auditZeroFabrication(fakeDrafts, 'Labourer with five years on building sites.', '').length === 0, JSON.stringify(api.auditZeroFabrication(fakeDrafts, 'Labourer with five years on building sites.', '')));
  const realClaim = {cvSummary: '', whyGoodFit: '', coverLetter: 'I hold a valid SIA door supervisor licence and a CSCS card.', outreach: ''};
  ok('audit: a real licence claim is still caught', api.auditZeroFabrication(realClaim, 'Labourer.', '').length > 0);
}

// --- expired cards are called out, current ones are left alone ---
{
  const expiredCv = `Jamie Roe — Warehouse Operative (Leeds)\njamie.roe@example.com · 07700 900123\nFLT counterbalance licence (expired 2023)\nCSCS card (valid to 2028)\n\nEXPERIENCE\nWarehouse Operative · ASOS, Barnsley (2019 - present)\n- Picking and packing orders to target.\n- Using handheld scanners.`;
  const health = api.analyzeCvHealth(expiredCv);
  ok('coach: an expired card is flagged', health.findings.some(f => /expired card/i.test(f.label)), JSON.stringify(health.findings.map(f => f.label)));
  ok('coach: a current card is not flagged', !health.findings.some(f => /passes|has passed/i.test(f.label)), JSON.stringify(health.findings.map(f => f.label)));
}

// --- a years-of-experience requirement is reported, not silently passed ---
{
  const shopAdv = 'Sales Assistant\nFenwick — Leeds LS1 5AT\n£11.94 per hour\n\nWe need an enthusiastic Sales Assistant with at least one year of retail experience to support our floor.\n\nRequirements:\n- 1 year retail experience essential';
  const firstJobCv = 'Casey Mullan\n07700 900124\n\nEXPERIENCE\nVolunteer Retail Assistant · St Gemma\'s Hospice Shop (2024)\n- Served customers on the till and handled cash and card payments.';
  const firstJob = generate('Sales Assistant', 'Fenwick', shopAdv, firstJobCv, 'Right to work in the UK');
  ok('screening: a years-of-experience requirement is reported', firstJob.det.findings.some(f => /experience asked for|experience requirement/i.test(f.label)), JSON.stringify(firstJob.det.findings.map(f => f.label)));
  const sampleDet = api.analyzeDeterministic(api.cleanPastedAdvert(S.advertText), S.cvText, S.extraInfo, constraints);
  ok('screening: an experience area the CV shows is not flagged', !sampleDet.findings.some(f => /^Experience requirement/i.test(f.label)), JSON.stringify(sampleDet.findings.map(f => f.label)));
}

// --- employer/place split on one-line cards ---
{
  const split = api.splitOrgAndPlace('International Society of Respiratory Viruses, Remote');
  ok('cards: an employer and a place split cleanly', Boolean(split) && split.org === 'International Society of Respiratory Viruses' && split.place === 'Remote', JSON.stringify(split));
  ok('cards: a town pair is not treated as an employer', api.splitOrgAndPlace('Leeds, West Yorkshire') === null);
}

// --- card text that used to read like a fault ---
{
  ok('cards: an identical pay range is written once', api.cleanJobSalaryText('£14.96 to £14.96 an hour') === '£14.96 an hour', api.cleanJobSalaryText('£14.96 to £14.96 an hour'));
  ok('cards: a real pay range survives', api.cleanJobSalaryText('£40,000 - £45,000 per annum') === '£40,000 - £45,000 per annum');
  ok('cards: a location glued onto the salary is cut off', api.cleanJobSalaryText('£40,000 - £45,000 per annum · Leeds, West Yorkshire') === '£40,000 - £45,000 per annum');
  ok('cards: a pay figure is never read as a contract type', !/£|per annum/.test(api.cleanJobTypeText('£40,000 - £45,000 per annum, Leeds')), api.cleanJobTypeText('£40,000 - £45,000 per annum, Leeds'));
  ok('cards: a real contract type still reads', api.cleanJobTypeText('Full-time, Permanent') === 'Full-time · Permanent', api.cleanJobTypeText('Full-time, Permanent'));
}

// --- relay scaffolding and card excerpts ---
{
  const junk = api.stripRelayArtefacts('[](https://www.charityjob.co.uk/jobs?Keywords=x# "Saved jobs")\n![Image 7: Sands ](javascript:void(0) "Sands ")\nCRM, Data and Insight Manager\n- Patrol the site and log incidents\n');
  ok('relay: link scaffolding is removed', !/https?:|javascript:|Saved jobs/.test(junk), JSON.stringify(junk));
  ok('relay: the advert lines and bullets survive', junk === 'CRM, Data and Insight Manager\n- Patrol the site and log incidents', JSON.stringify(junk));
  ok('cards: a button after the date is not part of it', api.cleanJobDateText('2 weeks ago Apply Now') === '2 weeks ago', api.cleanJobDateText('2 weeks ago Apply Now'));
  ok('cards: a plain posted date is untouched', api.cleanJobDateText('18 November 2026') === '18 November 2026');
}

// --- typography that used to destroy structure ---
{
  const dashed = api.sanitizeDocText('EXPERIENCE\nSUPERVISOR — THE SHOP — 2018 — PRESENT\n— Supervised five staff\n— Reconciled tills');
  ok('typography: an em-dash bullet stays on its own line', dashed.includes('\n- Supervised five staff'), JSON.stringify(dashed));
  ok('typography: an em-dash range stays one line', dashed.includes('SUPERVISOR - THE SHOP - 2018 - PRESENT'), JSON.stringify(dashed));
  ok('typography: a double full stop is collapsed', api.tidyDocPunctuation('this role would need.. The job also involves stock.') === 'this role would need. The job also involves stock.');
  ok('typography: an ellipsis is left alone', api.tidyDocPunctuation('Wait... really') === 'Wait... really');
  ok('typography: a comma before a full stop is tidied', api.tidyDocPunctuation('and that is it,.') === 'and that is it.');
}

// --- UK contract realities the advert states ---
{
  const base = (body) => `${body}\n\nDuties:\n- Pick orders and check stock\n- Keep the warehouse tidy\n\nRequirements:\n- Two years of warehouse experience\n`;
  const find = (advert, re) => api.analyzeDeterministic(advert, careCv, '', constraints).findings.find(f => re.test(f.label));

  ok('advert: agency placement is named as an agency', !!find(base('Warehouse Operative\nOur client, a national distributor, needs two pickers.\n£13.50 per hour'), /placed by an agency/));
  ok('advert: a direct employer is not called an agency', !find(base('Warehouse Operative\nWeald Trade Supplies is a family business in Leeds.\n£13.50 per hour'), /placed by an agency/));
  ok('advert: no-sponsorship wording is reported', !!find(base('Warehouse Operative\n£13.50 per hour\nPlease note we are unable to offer sponsorship for this role.'), /cannot sponsor a visa/));
  ok('advert: a normal advert raises no visa note', !find(base('Warehouse Operative\n£13.50 per hour\nRight to work in the UK required.'), /cannot sponsor a visa/));

  // The credential that is there but out of date: the exact case keyword matchers get wrong.
  ok('credential: an expired licence is cut from the evidence', !/\bsia\b/i.test(api.stripNegatedClaims('SIA licence (expired 2023)')), api.stripNegatedClaims('SIA licence (expired 2023)'));
  ok('credential: a current licence survives', /\bsia\b/i.test(api.stripNegatedClaims('SIA licence valid to 2027')));
  ok('credential: lapsed DBS is cut from the evidence', !/\bdbs\b/i.test(api.stripNegatedClaims('DBS certificate - lapsed 2022')));
  const siaAdvert = 'Security Officer\n£13.00 per hour\n\nDuties:\n- Patrol the site and log incidents\n\nRequirements:\n- SIA licence essential\n- Experience in security';
  const siaCv = 'Jamie Scott\njamie@example.com\nLeeds LS1\n\nEXPERIENCE\nSecurity Officer - Securitas (2015 - 2024)\n- Patrolled three sites per shift\n- Wrote 200 incident reports a year\n\nLICENCES\nSIA licence (expired 2023)';
  const siaDet = api.analyzeDeterministic(siaAdvert, siaCv, '', constraints);
  ok('credential: an expired SIA licence is not counted as held', !siaDet.proven.includes('SIA licence'), siaDet.proven.join(','));
  ok('credential: it is listed as not shown instead', siaDet.missing.includes('SIA licence'), siaDet.missing.join(','));

  const lapsedCv = "Jamie Scott\njamie@example.com\n\nEXPERIENCE\nWarehouse Operative - ASOS (2019 - 2024)\n- Picked and packed orders\n\nFLT counterbalance licence (expired 2023)";
  const quoted = {cvSummary: 'WORK EXPERIENCE\n2019 to Present\n- Picked and packed orders\n\nFLT counterbalance licence (expired 2023)', whyGoodFit: '', coverLetter: '', outreach: ''};
  ok('audit: quoting the CV\'s own expired licence is not fabrication', api.auditZeroFabrication(quoted, lapsedCv, '').length === 0, api.auditZeroFabrication(quoted, lapsedCv, '').join(','));
  const claimed = {cvSummary: 'I hold a valid forklift licence and use it daily.', whyGoodFit: '', coverLetter: '', outreach: ''};
  ok('audit: claiming a lapsed licence is still caught', api.auditZeroFabrication(claimed, lapsedCv, '').includes('Forklift licence'));

  const sponsorAdvert = base('Warehouse Operative\n£13.50 per hour\nWe are unable to offer sponsorship for this role.');
  const needVisa = api.analyzeDeterministic(sponsorAdvert, careCv, '', Object.assign({}, constraints, {needSponsorship: true}));
  ok('sponsorship: a no-sponsorship advert becomes a dealbreaker when sponsorship is needed', !!needVisa.findings.find(f => f.level === 'red' && /no visa sponsorship/.test(f.label)));
  ok('sponsorship: it stays a caution when it is not needed', !api.analyzeDeterministic(sponsorAdvert, careCv, '', constraints).findings.some(f => f.level === 'red' && /sponsorship/.test(f.label)));

  const earlyAdvert = base('Warehouse Operative\n£13.50 per hour\nShifts start at 05:00, Monday to Friday.');
  ok('travel: a pre-06:00 start with public transport is raised', !!api.analyzeDeterministic(earlyAdvert, careCv, '', Object.assign({}, constraints, {transit: true})).findings.find(f => /first bus/.test(f.label)));
  ok('travel: it is not raised when driving', !api.analyzeDeterministic(earlyAdvert, careCv, '', Object.assign({}, constraints, {transit: false})).findings.some(f => /first bus/.test(f.label)));

  ok('advert: a re-advertised post is noted', !!api.analyzeDeterministic(base('Warehouse Operative\n£13.50 per hour\nThis role has been re-advertised.'), careCv, '', constraints).findings.find(f => /re-advertised/.test(f.label)));

  const holiday = api.analyzeDeterministic('Warehouse Operative\n£13.50 per hour, inclusive of holiday pay\n\nDuties:\n- Pick orders and check stock\n\nRequirements:\n- Warehouse experience', careCv, '', constraints);
  const holLine = holiday.findings.find(f => /rolled-up holiday/.test(f.label));
  ok('pay: rolled-up holiday pay is converted to a basic rate', !!holLine && /£12\.05\/hr basic/.test(holLine.label), holLine && holLine.label);

  const prorata = api.analyzeDeterministic('Administrator\nSalary: £24,000 per annum pro rata, 18.75 hours per week\n\nDuties:\n- Manage records and bookings\n\nRequirements:\n- Experience in an office', officeCv, '', constraints);
  const proLine = prorata.findings.find(f => /Pro-rata:/.test(f.label));
  ok('pay: pro-rata salary is converted to the real figure', !!proLine && /£12,000/.test(proLine.label), proLine && proLine.label);
  ok('pay: the pro-rata rate is per hour too', !!proLine && /12\.31\/hr/.test(proLine.label), proLine && proLine.label);
  const noHours = api.analyzeDeterministic('Administrator\nSalary: £24,000 per annum pro rata\n\nDuties:\n- Manage records\n\nRequirements:\n- Office experience', officeCv, '', constraints);
  ok('pay: pro-rata without hours stays a caution, no invented figure', !noHours.findings.some(f => /Pro-rata:/.test(f.label)) && noHours.findings.some(f => /Pro-rata \/ FTE/.test(f.label)));
}

// --- CVs as they actually arrive ---
{
  const amyCaps = `AMY CLARKE\nAMY.CLARKE@EXAMPLE.COM — 07700 900321 — SHEFFIELD S2\n\nEXPERIENCE\nSUPERVISOR — THE GADGET SHOP — 2018 — PRESENT\n— Supervised a team of five across a 4,000 sq ft store\n— Reconciled tills totalling £8,000 per day\n`;
  const amyHealth = api.analyzeCvHealth(amyCaps);
  ok('cv: em-dash bullets count as bullets', amyHealth.stats.bullets === 2, amyHealth.stats.bullets);
  ok('cv: em-dash date range counts as a role', amyHealth.stats.roles === 1, amyHealth.stats.roles);
  ok('cv: em-dash bullets are reviewed as duties', amyHealth.findings.every(f => !/No bullet points/.test(f.label)));

  const slashDates = `Nadia Hussain\nnadia.hussain@example.com\nBradford BD1\n\nEMPLOYMENT HISTORY\nPharmacy Dispenser | Boots | 01/2019 - 06/2024\n- Dispensed 200 prescriptions per day\n\nCounter Assistant | Rowlands Pharmacy | 09/2016 - 12/2018\n- Served 80 customers a day\n`;
  ok('cv: MM/YYYY date ranges count as roles', api.analyzeCvHealth(slashDates).stats.roles === 2, api.analyzeCvHealth(slashDates).stats.roles);

  const emoji = `Kai Robinson\nkai.robinson@example.com\nLeeds LS9\n\n🚀 PROFILE\nFast learner with 2 years in food production.\n\n💼 EXPERIENCE\nProduction Operative — Fox's Biscuits (2022 – Present)\n▪ Operated two packing lines producing 3,000 packs an hour\n▪ Completed quality checks every 30 minutes\n\n📚 EDUCATION\nLevel 2 Food Safety`;
  const emojiHealth = api.analyzeCvHealth(emoji);
  ok('cv: emoji headings still give sections', emojiHealth.stats.sections.includes('experience') && emojiHealth.stats.sections.includes('education'), emojiHealth.stats.sections.join('/'));
  ok('cv: arrow/square bullets count as bullets', emojiHealth.stats.bullets === 2, emojiHealth.stats.bullets);
  ok('cv: a name with an emoji loses the emoji', api.extractCvAndAdvertContext('Zoe Bennett 🎯\nzoe@example.com\nLeeds', '', []).candidateName === 'Zoe Bennett');

  const pipes = `| Name | Tomasz Kowalski |\n| Email | t.kowalski@example.com |\n\n| EXPERIENCE | |\n| Production Operative | Walkers Snacks |\n| 2020 - 2024 | Ran two packing lines |\n`;
  ok('cv: pipe tables yield a name', api.extractCvAndAdvertContext(pipes, '', []).candidateName === 'Tomasz Kowalski');
  ok('cv: pipe tables keep a dated role', api.analyzeCvHealth(pipes).stats.roles === 1, api.analyzeCvHealth(pipes).stats.roles);

  const twoCol = `SAM OKAFOR\nNorwich NR1 3AB\n07700 900123\n\nSKILLS                    EXPERIENCE\nSage 50                   Office Administrator | Norse Community Services\nExcel                     2019 - 2024\nReception                 - Managed reception and room bookings\n`;
  const twoColHealth = api.analyzeCvHealth(twoCol);
  ok('cv: two-column paste yields a role', twoColHealth.stats.roles === 1, twoColHealth.stats.roles);
  ok('cv: two-column paste yields the duty', twoColHealth.stats.bullets === 1, twoColHealth.stats.bullets);

  ok('cv: a job title is never taken as the name', api.extractCvAndAdvertContext('Warehouse Operative\n\nSUMMARY\nHardworking operative with 4 years of experience.', '', []).candidateName === '');
  ok('cv: a heading is never taken as the name', api.extractCvAndAdvertContext('KEY SKILLS\nCustomer service and cash handling.\n', '', []).candidateName === '');
  ok('cv: "Name:" label is understood', api.extractCvAndAdvertContext('CURRICULUM VITAE\n\nName: Peter Adeyemi\nTelephone: 07700 900202', '', []).candidateName === 'Peter Adeyemi');
}

// --- closing dates on the cards ---
{
  const day = 86400000;
  const iso = (offset) => new Date(Date.now() + offset * day).toISOString().slice(0, 10);
  ok('closing: yesterday reads as closed', api.jobClosingState({closingDate: iso(-1)})?.tone === 'red');
  ok('closing: in two days reads as closing soon', api.jobClosingState({closingDate: iso(2)})?.label === 'Closes in 2 days');
  ok('closing: today reads plainly', api.jobClosingState({closingDate: iso(0)})?.label === 'Closes today');
  ok('closing: far ahead adds no badge', api.jobClosingState({closingDate: iso(20)}) === null);
  ok('closing: no date adds no badge', api.jobClosingState({}) === null);
  ok('closing: unreadable date adds no badge', api.jobClosingState({closingDate: 'ASAP'}) === null);
}

// --- a remote advert keeps saying so ---
{
  ok('cards: remote is kept, not replaced by the search postcode', api.cleanJobLocationText('Remote', 'LS1 4AP') === 'Remote', api.cleanJobLocationText('Remote', 'LS1 4AP'));
  ok('cards: hybrid is kept', api.cleanJobLocationText('Hybrid', 'LS1 4AP') === 'Hybrid');
  ok('cards: a real town still wins over the fallback', api.cleanJobLocationText('Leeds', 'LS1 4AP') === 'Leeds');
}

// --- pinned advert comparison ---
{
  const jobs = [
    {title: 'Security Officer', company: 'Northern Guarding', description: 'Requirements:\n- Valid SIA licence essential\n- Own car required', proven: ['Customer service']},
    {title: 'Store Assistant', company: 'Toolstation', description: 'Requirements:\n- Customer service experience essential\n- Own car required', proven: ['Customer service']}
  ];
  const model = api.buildCompareModel(jobs, '');
  ok('compare: one column per pinned advert', model.columns.length === 2);
  ok('compare: an employer is carried onto the column', model.columns[0].company === 'Northern Guarding');
  ok('compare: requirements line up across adverts', model.rows.length >= 3, JSON.stringify(model.rows.map(r => r.label)));
  ok('compare: every bullet of a list is read, not just the first', model.rows.some(r => /own car/i.test(r.label)), JSON.stringify(model.rows.map(r => r.label)));
  ok('compare: each cell states evidence or the gap', model.rows.every(r => r.cells.every(c => ['In your CV', 'Not shown in your CV', '\u2014'].includes(c.text))));
  ok('compare: capped at three adverts', api.buildCompareModel([...jobs, ...jobs, ...jobs]).columns.length === 3);
  ok('compare: no adverts means no rows', api.buildCompareModel([]).rows.length === 0);
  const withClosing = api.buildCompareModel([{title: 'Closing job', company: 'X', description: '', closingDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)}]);
  ok('compare: a closing date is carried onto the column', /^Closes in 2 days$/.test(withClosing.columns[0].closing), withClosing.columns[0].closing);
}

if (failures) {
  console.error(`\n${failures} document quality check(s) failed`);
  process.exit(1);
}
console.log('\nAll document quality checks passed');
