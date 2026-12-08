import {spawnSync} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');

let failures = 0;
function check(name, actual, expected) {
  const ok = Object.is(actual, expected);
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` — got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`}`);
}

const lines = html.split('\n');
const scriptStart = lines.indexOf('<script>');
const scriptEnd = lines.lastIndexOf('</script>');
if (scriptStart === -1 || scriptEnd === -1 || scriptEnd <= scriptStart) {
  console.error('FAIL could not locate inline <script> block in index.html');
  process.exit(1);
}
const inlineScript = lines.slice(scriptStart + 1, scriptEnd).join('\n');

// 1. Whole inline script must be valid JavaScript.
const tmp = mkdtempSync(path.join(tmpdir(), 'checkfirst-smoke-'));
const scriptFile = path.join(tmp, 'inline.js');
writeFileSync(scriptFile, inlineScript);
const syntax = spawnSync(process.execPath, ['--check', scriptFile], {encoding: 'utf8'});
check('inline script passes node --check', syntax.status, 0);
if (syntax.status !== 0) {
  console.error(syntax.stderr);
  process.exit(1);
}

// 2. Extract the pure-logic segments we can exercise under Node.
function segment(startMarker, endMarker) {
  const s = lines.findIndex(l => l.startsWith(startMarker));
  const e = lines.findIndex(l => l.startsWith(endMarker));
  if (s === -1 || e === -1 || e <= s) throw new Error(`segment ${startMarker} .. ${endMarker} not found`);
  return lines.slice(s, e).join('\n');
}

const metaLine = lines.find(l => l.startsWith('const GENERIC_JOB_META_RE ='));
// Title guards, employer-chrome cleaning, salary extraction and the postcode->region map sit
// between the generic-meta regex and sanitizeJobMeta; the board parsers call all of them.
const listingHelpersBlock = segment('const NOT_A_TITLE_RE', 'function sanitizeJobMeta');
const queryBlock = segment('const QUERY_FLUFF_RE', 'const DEFAULT_PROXY_URL');
const skillBlock = segment('const SKILL_BANK', 'const CREDENTIAL_GUARD');
const inferenceBlock = segment('const ATS_INFERENCE_RULES', 'function analyzeDeterministic');
const parserBlock = segment('function isMarkdownRelayText', 'async function evaluateListingForCard');
const digestBlock = segment('function extractAdvertDigest', 'function removeUploadedJob');
const roleNoiseBlock = segment('const CV_ROLE_NOISE_RE', 'function analyzeCvExperienceProfile');

const sandbox = {
  URL,
  URLSearchParams,
  document: {getElementById: () => ({checked: false, value: ''})},
  location: {protocol: 'https:'},
  readConstraintsFromUI: () => ({}),
  DOMParser: class {
    parseFromString() {
      return {getElementById: () => null, querySelectorAll: () => []};
    }
  },
  fetchWithFallback: async () => '',
};
vm.createContext(sandbox);
vm.runInContext(`${metaLine}\n${listingHelpersBlock}\n${queryBlock}\n${skillBlock}\n${inferenceBlock}\n${parserBlock}\n${digestBlock}\n${roleNoiseBlock}`, sandbox);

const {
  normalizeSearchKeywords,
  moneyOnly,
  cleanCompanyName,
  regionOfPostcode,
  slugifyForBoard,
  buildExternalUrl,
  isBotBlockHtml,
  isServiceDownHtml,
  isMarkdownRelayText,
  parseMarkdownJobListings,
  normalizeScrapedJobItem,
  stripAdvertLeadIns,
  buildAdvertAnalysisText,
  fetchNhsJobs,
  fetchReedJobs,
  fetchCvLibraryJobs,
  fetchDwpJobs,
  fetchTotaljobsJobs,
  fetchJobsiteJobs,
  fetchCharityJobJobs,
  atsKeywordsForRole,
  rankListingsByAtsKeywords,
  atsFilterListings,
  parseTeachingVacanciesJobs,
  preferLocalListings,
  titleFromJobUrl,
  parseReedApiJson,
  stripRoleNoise,
  inferSkillsFromExperience,
  fetchCsjJobs,
  filterListingsByRoleFit,
  interleaveBySource,
  buildCardSnippet,
  structureJobDescription,
  formatJobCardDescriptionHtml,
  extractAdvertDigest,
  extractMainDuties,
  cfTitleFromLd,
  cfSalaryFromLd,
  cfJobTypeFromLd,
} = sandbox;

// 3. normalizeSearchKeywords: raw/weird role strings -> core 1-3 word keywords.
check('normal: clean role untouched', normalizeSearchKeywords('Customer Service Advisor'), 'Customer Service Advisor');
check('normal: brackets + dash suffix stripped', normalizeSearchKeywords('Senior Care Assistant (Nights) - Bupa Care Homes'), 'Care Assistant');
check('normal: comma + postcode stripped', normalizeSearchKeywords('Kitchen Porter, Leeds LS6 2BG'), 'Kitchen Porter');
check('normal: slash alternatives keep first', normalizeSearchKeywords('office admin / receptionist'), 'office admin');
check('normal: pipe separators keep first', normalizeSearchKeywords('Warehouse Operative | Nights | ASDA'), 'Warehouse Operative');
check('normal: digits dropped, 3-word cap', normalizeSearchKeywords('HGV Class 2 Driver'), 'HGV Class Driver');
check('normal: trailing "in <town>" stripped', normalizeSearchKeywords('Care Assistant in Leeds'), 'Care Assistant');
check('normal: apostrophes kept', normalizeSearchKeywords("Driver's Mate"), "Driver's Mate");
check('normal: empty input -> empty', normalizeSearchKeywords(''), '');
check('normal: junk input falls back cleanly', normalizeSearchKeywords('!!! ???'), '');

// 4. slugifyForBoard.
check('slug: basic', slugifyForBoard('Care Assistant'), 'care-assistant');
check('slug: ampersand expanded', slugifyForBoard('Hair & Beauty'), 'hair-and-beauty');

// 5. buildExternalUrl per board (Reed slug format, query fallbacks, normalization).
check('reed: slug with textual town', buildExternalUrl('reed', 'Senior Care Assistant (Nights)', 'Leeds', '10', 'any'),
  'https://www.reed.co.uk/jobs/care-assistant-jobs-in-leeds?proximity=10');
check('reed: slug + part-time filter', buildExternalUrl('reed', 'care assistant', 'Leeds', '10', 'part_time'),
  'https://www.reed.co.uk/jobs/care-assistant-jobs-in-leeds?proximity=10&parttime=true');
check('reed: postcode location falls back to query string', buildExternalUrl('reed', 'care assistant', 'LS6 2BG', '10', 'any'),
  'https://www.reed.co.uk/jobs?keywords=care+assistant&location=LS6+2BG&proximity=10');
check('reed: no keywords -> query string', buildExternalUrl('reed', '', 'Leeds', '10', 'any'),
  'https://www.reed.co.uk/jobs?location=Leeds&proximity=10');
check('reed: no location -> keyword-only slug', buildExternalUrl('reed', 'Kitchen Porter', '', '10', 'any'),
  'https://www.reed.co.uk/jobs/kitchen-porter-jobs');
check('nhs: normalized keywords', buildExternalUrl('nhs', 'Senior Care Assistant (Nights)', 'Leeds', '10', 'any'),
  'https://www.jobs.nhs.uk/candidate/search/results?keyword=Care+Assistant&location=Leeds&distance=10');
check('dwp: normalized keywords on Work Hub', buildExternalUrl('dwp', 'office admin / receptionist', 'Leeds', '10', 'any'),
  'https://www.jobs.service.gov.uk/jobs/search?keywords=office+admin&location=Leeds');
check('dwp: no location omits param', buildExternalUrl('dwp', 'care assistant', '', '10', 'any'),
  'https://www.jobs.service.gov.uk/jobs/search?keywords=care+assistant');
check('cvlib: normalized keywords', buildExternalUrl('cvlib', 'Kitchen Porter, Leeds', 'Leeds', '10', 'any'),
  'https://www.cv-library.co.uk/jobs?q=Kitchen+Porter&location=Leeds&distance=10');
check('indeed: composed OR query preserved', buildExternalUrl('indeed', '(care assistant) OR "Team Leader"', 'Leeds', '10', 'any').startsWith('https://uk.indeed.com/jobs?q='), true);

// 6. Bot-wall / outage detection.
check('bot: cloudflare challenge detected', isBotBlockHtml('<html><title>Just a moment...</title></html>'), true);
check('bot: cf challenge-platform detected', isBotBlockHtml('<div id="challenge-platform">x</div>'), true);
check('bot: incapsula detected', isBotBlockHtml('Request unsuccessful. Incapsula error id'), true);
check('bot: normal page not flagged', isBotBlockHtml('<html><body><article>Care Assistant role</article></body></html>'), false);
check('down: DWP service error detected', isServiceDownHtml('<h1>Sorry, there is a problem with the service</h1>'), true);

// 7. Markdown relay listings (r.jina.ai style output).
const markdown = [
  'Title: Care Assistant Jobs in Leeds',
  'URL Source: https://www.reed.co.uk/jobs/care-assistant-jobs-in-leeds',
  'Markdown Content:',
  '',
  '[Care Assistant](/jobs/care-assistant-jobs/11111111)',
  'Posted by Helping Hands',
  '£11.50 an hour',
  'Full-time',
  '',
  '[Warehouse Operative](https://www.reed.co.uk/jobs/warehouse-operative-jobs/22222222)',
  'Posted by Acme Logistics',
  '£12 an hour',
].join('\n');
check('markdown: detected as markdown', isMarkdownRelayText(markdown), true);
const mdJobs = parseMarkdownJobListings(markdown, {
  source: 'Reed', origin: 'https://www.reed.co.uk',
  urlRe: /(?:reed\.co\.uk)?\/jobs\/[^/]+\/\d+/i, fallbackLoc: 'Leeds',
});
check('markdown: 2 listings parsed', mdJobs.length, 2);
check('markdown: title extracted', mdJobs[0]?.title, 'Care Assistant');
check('markdown: pay extracted', /\u00a3/.test(mdJobs[0]?.payText || ''), true);

// 7b. Board-card field cleaning (the failures seen in live runs: a glued DWP salary, page chrome
// in the employer slot, a job id used as a title, and a national feed ignoring the radius).
check('dwp: salary keeps only the money phrase', moneyOnly('\u00a333,000Total weekly hours 50Shift Pattern'), '\u00a333,000');
check('dwp: hourly pay keeps its unit', moneyOnly('\u00a313.20 per hour, 36 hours per week'), '\u00a313.20 per hour');
check('dwp: no money means no salary', moneyOnly('Competitive'), '');
check('dwp: pay range survives', moneyOnly('\u00a324,000 - \u00a327,000 per annum, 37 hours'), '\u00a324,000 - \u00a327,000 per annum');
check('charity: page chrome is not an employer', cleanCompanyName('Posted today Apply Now'), '');
check('charity: a real employer survives cleaning', cleanCompanyName('Hestia, Chatham'), 'Hestia, Chatham');
check('charity: employment type is not part of the name', cleanCompanyName('Bupa Care Homes Full time'), 'Bupa Care Homes');
check('region: LS1 is Yorkshire', regionOfPostcode('LS1 4AP'), 'yorkshire');
check('region: CH41 is North West', regionOfPostcode('CH41 1AA'), 'north west');
check('region: a town name does not filter', regionOfPostcode('Leeds'), '');

// 7c. The same three defects, through the markdown relay path that live searches actually use.
const relayDwp = [
  '[Store Detective](https://www.jobs.service.gov.uk/jobs/abcdef123456)',
  'Mitie - Leeds, Bradford, Halifax, Salary: \u00a333,000Total weekly hours 50Shift Pattern',
  'Permanent',
  'Save to favourites'
].join('\n');
const relayDwpJobs = parseMarkdownJobListings(relayDwp, {
  source: 'DWP Work Hub', origin: 'https://www.jobs.service.gov.uk',
  urlRe: /(?:jobs\.service\.gov\.uk)?\/jobs\/[0-9a-f]{12,}/i, fallbackLoc: 'LS1 4AP'
});
check('relay dwp: salary is only the money', relayDwpJobs[0]?.salary, '\u00a333,000');
check('relay dwp: location keeps the town, not the pay label', relayDwpJobs[0]?.location, 'Leeds, Bradford, Halifax');
check('relay dwp: employer is the real one', relayDwpJobs[0]?.company, 'Mitie');

const relayCharity = [
  '[Executive and Administrative Assistant](https://www.charityjob.co.uk/jobs/isrv/exec-assistant/123456)',
  'Posted today Apply Now',
  'International Society of Respiratory Viruses, Remote',
  '\u00a335,000 - \u00a345,000 per year'
].join('\n');
const relayCharityJobs = parseMarkdownJobListings(relayCharity, {
  source: 'CharityJob', origin: 'https://www.charityjob.co.uk',
  urlRe: /(?:charityjob\.co\.uk)?\/jobs\/[a-z0-9-]+\/[a-z0-9-]+\/\d+/i, fallbackLoc: 'LS1 4AP'
});
check('relay charity: page chrome is not the employer', /^(?:posted|apply now)/i.test(relayCharityJobs[0]?.company || ''), false);
check('relay charity: pay range survives', relayCharityJobs[0]?.salary, '\u00a335,000 - \u00a345,000 per year');

const relayCvLib = [
  '[225900542](https://www.cv-library.co.uk/job/225900542/warehouse-team-leader-willenhall)',
  'Back to Top',
  'LS1 4AP',
  'Pay not stated'
].join('\n');
const relayCvLibJobs = parseMarkdownJobListings(relayCvLib, {
  source: 'CV-Library', origin: 'https://www.cv-library.co.uk',
  urlRe: /(?:cv-library\.co\.uk)?\/job\/\d+/i, fallbackLoc: 'LS1 4AP'
});
check('relay cvlib: a job id is never used as a title', /^\d+$/.test(relayCvLibJobs[0]?.title || ''), false);
check('relay cvlib: the role is recovered from the advert URL', relayCvLibJobs[0]?.title, 'Warehouse Team Leader Willenhall');
check('slug: title recovered from a job URL', titleFromJobUrl('https://www.cv-library.co.uk/job/225911395/warehouse-team-leader-1-10pm-willenhall'), 'Warehouse Team Leader 1 10pm Willenhall');
check('slug: a bare id URL yields nothing', titleFromJobUrl('https://www.cv-library.co.uk/job/225900542/x'), '');
check('slug: query strings are ignored', titleFromJobUrl('https://www.reed.co.uk/jobs/care-assistant/123?src=search'), 'Care Assistant');

// 8. Generic raw-HTML fallback when card selectors are outdated.
const reedHtml = `<html><body><div class="results">
<a class="some-new-class" href="/jobs/care-assistant-jobs/11111111?src=search">Care Assistant</a>
<a href="/jobs/warehouse-operative-jobs/33333333">  Warehouse Operative &amp; Picker </a>
<a href="/jobs/x/44444444">  Warehouse Operative &amp; Picker </a>
</div></body></html>`;
sandbox.fetchWithFallback = async () => reedHtml;
const reedJobs = await fetchReedJobs('care assistant', 'Leeds', '10', 'any');
check('reed fallback: 3 unique listings', reedJobs.length, 3);
check('reed fallback: entity-decoded title', reedJobs[1]?.title, 'Warehouse Operative & Picker');
check('reed fallback: absolute URL', reedJobs[0]?.url, 'https://www.reed.co.uk/jobs/care-assistant-jobs/11111111');

const cvlibHtml = `<html><body><div class="results">
<a class="title" href="/job/98765432">Health Care Assistant</a>
<a href="https://www.cv-library.co.uk/job/87654321?flow=1">Domiciliary Care Worker</a>
</div></body></html>`;
sandbox.fetchWithFallback = async () => cvlibHtml;
const cvJobs = await fetchCvLibraryJobs('care', 'Leeds', '10');
check('cvlib fallback: 2 listings', cvJobs.length, 2);
check('cvlib fallback: title', cvJobs[0]?.title, 'Health Care Assistant');
check('cvlib fallback: absolute URL', cvJobs[1]?.url, 'https://www.cv-library.co.uk/job/87654321');

// 9. CV-Library slug-URL retry when the query-string search yields nothing.
const cvSlugCalls = [];
const cvSlugHtml = `<html><body><div class="results">
<a class="title" href="/job/11112222">Care Assistant</a>
<a href="https://www.cv-library.co.uk/job/33334444/home-carer">Home Carer</a>
</div></body></html>`;
sandbox.fetchWithFallback = async (url) => {
  cvSlugCalls.push(url);
  return cvSlugCalls.length === 1 ? '' : cvSlugHtml;
};
const cvSlugJobs = await fetchCvLibraryJobs('care assistant', 'Leeds', '10');
check('cvlib slug retry: 2 listings after empty query search', cvSlugJobs.length, 2);
check('cvlib slug retry: second attempt uses slug URL', cvSlugCalls[1], 'https://www.cv-library.co.uk/care-assistant-jobs-in-leeds');
check('cvlib slug retry: slugged detail URL kept', cvSlugJobs[1]?.url, 'https://www.cv-library.co.uk/job/33334444/home-carer');

// 10. DWP Work Hub card parser (new jobs.service.gov.uk markup).
const fakeDwpAnchor = {
  textContent: 'Care Assistant',
  getAttribute: (n) => (n === 'href' ? '/jobs/6b001aef834a07ae16fbf0c6' : null),
  closest: () => ({ textContent: 'Care Assistant\nMash Care - Bradford\n\u00a313 to \u00a313 an hour\nAdded on 20 Nov 2026\nSave to favourites' }),
};
const dwpCard = sandbox.parseDwpWorkHubCard(fakeDwpAnchor, 'Leeds');
check('dwp card: title', dwpCard?.title, 'Care Assistant');
check('dwp card: company split from combo line', dwpCard?.company, 'Mash Care');
check('dwp card: location split from combo line', dwpCard?.location, 'Bradford');
// A rate repeated on both sides of a range is one rate, not a range.
check('dwp card: pay extracted', dwpCard?.payText, '\u00a313 an hour');
check('dwp card: absolute URL', dwpCard?.url, 'https://www.jobs.service.gov.uk/jobs/6b001aef834a07ae16fbf0c6');
const dwpReject = sandbox.parseDwpWorkHubCard({ ...fakeDwpAnchor, textContent: 'Read more', getAttribute: (n) => (n === 'href' ? '/jobs/6b001aef834a07ae16fbf0c6' : null) }, 'Leeds');
check('dwp card: "Read more" anchor rejected', dwpReject, null);

const dwpHtml = `<html><body><ul>
<li><h2><a href="/jobs/6b001aef834a07ae16fbf0c6">Care Assistant</a></h2></li>
<li><h2><a href="https://www.jobs.service.gov.uk/jobs/6af1af6319ccb0f6eef0e9de">Health Care Assistant / Support Worker</a></h2></li>
<li><h2><a href="/jobs/6b001aef834a07ae16fbf0c6">Care Assistant</a></h2></li>
</ul></body></html>`;
sandbox.fetchWithFallback = async () => dwpHtml;
const dwpJobs = await fetchDwpJobs('care assistant', 'Leeds', '10');
check('dwp fallback: 2 unique listings', dwpJobs.length, 2);
check('dwp fallback: title', dwpJobs[0]?.title, 'Care Assistant');
check('dwp fallback: absolute URL', dwpJobs[1]?.url, 'https://www.jobs.service.gov.uk/jobs/6af1af6319ccb0f6eef0e9de');

// 11. DWP Work Hub markdown relay output (r.jina.ai style).
const dwpMd = [
  'Title: Jobs in Leeds - Job Search',
  'URL Source: https://www.jobs.service.gov.uk/jobs/search?keywords=care%20assistant&location=Leeds',
  'Markdown Content:',
  '',
  '## [Care Assistant \u2013 Bradford & Surrounding Areas](https://www.jobs.service.gov.uk/jobs/6b001aef834a07ae16fbf0c6)',
  'Mash Care - Bradford',
  '\u00a313 to \u00a313 an hour',
  'Field-based Permanent Full time',
  'Looking for a care role where you can build relationships, help people live independently and be part of a supportive team?',
].join('\n');
const dwpMdJobs = parseMarkdownJobListings(dwpMd, {
  source: 'DWP Work Hub', origin: 'https://www.jobs.service.gov.uk',
  urlRe: /(?:jobs\.service\.gov\.uk)?\/jobs\/[0-9a-f]{12,}/i, fallbackLoc: 'Leeds',
});
check('dwp markdown: 1 listing parsed', dwpMdJobs.length, 1);
check('dwp markdown: title extracted', dwpMdJobs[0]?.title, 'Care Assistant \u2013 Bradford & Surrounding Areas');
check('dwp markdown: company split cleanly', dwpMdJobs[0]?.company, 'Mash Care');
check('dwp markdown: pay extracted', dwpMdJobs[0]?.payText, '\u00a313 an hour');
check('dwp markdown: location split cleanly (not type badges)', dwpMdJobs[0]?.location, 'Bradford');
check('dwp markdown: jobType extracted separately', dwpMdJobs[0]?.jobType, 'Field-based \u00b7 Permanent \u00b7 Full-time');
check('dwp markdown: metadata stripped from description', /Mash Care|\u00a313|Field-based/.test(dwpMdJobs[0]?.description || ''), false);

// 12. New boards: URL builders.
check('csj: quick search URL', buildExternalUrl('csj', 'Senior Care Assistant (Nights)', 'Leeds', '10', 'any'),
  'https://www.civilservicejobs.service.gov.uk/csr/jobs.cgi?searchtype=jobs&searchmode=quick&keyword=Care+Assistant&location=Leeds');
check('csj: no location omits param', buildExternalUrl('csj', 'care assistant', '', '10', 'any'),
  'https://www.civilservicejobs.service.gov.uk/csr/jobs.cgi?searchtype=jobs&searchmode=quick&keyword=care+assistant');
check('totaljobs: slug with textual town', buildExternalUrl('totaljobs', 'Senior Care Assistant (Nights)', 'Leeds', '10', 'any'),
  'https://www.totaljobs.com/jobs/care-assistant/in-leeds');
check('totaljobs: postcode location falls back to query string', buildExternalUrl('totaljobs', 'care assistant', 'LS6 2BG', '10', 'any'),
  'https://www.totaljobs.com/jobs?Keywords=care+assistant&Location=LS6+2BG&Radius=10');
check('totaljobs: no location', buildExternalUrl('totaljobs', 'Kitchen Porter', '', '10', 'any'),
  'https://www.totaljobs.com/jobs/kitchen-porter');
check('jobsite: slug with textual town', buildExternalUrl('jobsite', 'office admin / receptionist', 'Leeds', '10', 'any'),
  'https://www.jobsite.co.uk/jobs/office-admin/leeds');
check('jobsite: no location', buildExternalUrl('jobsite', 'care assistant', '', '10', 'any'),
  'https://www.jobsite.co.uk/jobs/care-assistant');
check('charityjob: normalized keywords', buildExternalUrl('charityjob', 'Kitchen Porter, Leeds', 'Leeds', '10', 'any'),
  'https://www.charityjob.co.uk/jobs?Keywords=Kitchen+Porter&Locations=Leeds');
check('linkedin: pre-filtered search link', buildExternalUrl('linkedin', 'Senior Care Assistant (Nights)', 'Leeds', '10', 'any'),
  'https://www.linkedin.com/jobs/search/?keywords=Care+Assistant&location=Leeds');

// 13. New boards: bot-wall / denial detection.
check('bot: civil service jobs "Quick check needed" wall', isBotBlockHtml('<html><title>Quick Check Needed</title><body>We just need to confirm you are a real person.</body></html>'), true);
check('bot: akamai edgesuite denial detected', isBotBlockHtml('You don\'t have permission to access this server. https://errors.edgesuite.net/18.x'), true);

// 14. New boards: generic raw-HTML anchor fallbacks.
const totaljobsHtml = `<html><body><div class="results">
<a class="new-class" href="/job/care-assistant/routes-healthcare-north-job108401292"><style data-emotion="res xrpel9">.res-xrpel9{display:flex;}</style>Care Assistant</a>
<a href="https://www.totaljobs.com/job/care-assistant-days/care-uk-job108340336">Care Assistant days</a>
<a href="/job/care-assistant/routes-healthcare-north-job108401292">Care Assistant</a>
</div></body></html>`;
sandbox.fetchWithFallback = async () => totaljobsHtml;
const totaljobsJobs = await fetchTotaljobsJobs('care assistant', 'Leeds', '10');
check('totaljobs fallback: 2 unique listings', totaljobsJobs.length, 2);
check('totaljobs fallback: title (style stripped)', totaljobsJobs[0]?.title, 'Care Assistant');
check('totaljobs fallback: absolute URL', totaljobsJobs[1]?.url, 'https://www.totaljobs.com/job/care-assistant-days/care-uk-job108340336');

const jobsiteHtml = `<html><body><div class="results">
<a class="title" href="/job/979902716">Support Worker</a>
<a href="https://www.jobsite.co.uk/job/care-assistant/12345678">Care Assistant</a>
<a href="/job/979902716">Support Worker</a>
</div></body></html>`;
sandbox.fetchWithFallback = async () => jobsiteHtml;
const jobsiteJobs = await fetchJobsiteJobs('care', 'Leeds', '10');
check('jobsite fallback: 2 unique listings', jobsiteJobs.length, 2);
check('jobsite fallback: title', jobsiteJobs[0]?.title, 'Support Worker');
check('jobsite fallback: absolute URL', jobsiteJobs[1]?.url, 'https://www.jobsite.co.uk/job/care-assistant/12345678');

const charityHtml = `<html><body><div class="results">
<a class="title" href="/jobs/muslim-aid/community-fundraising-volunteers-senior-officer-/1092927">Community Fundraising Volunteers Senior Officer</a>
<a href="https://www.charityjob.co.uk/jobs/oxfam/Trusts-Fundraiser-Manager/1093000">Trusts Fundraiser Manager</a>
</div></body></html>`;
sandbox.fetchWithFallback = async () => charityHtml;
const charityJobs = await fetchCharityJobJobs('fundraising', 'London', '10');
check('charityjob fallback: only title-matching listings survive', charityJobs.length, 1);
check('charityjob fallback: title', charityJobs[0]?.title, 'Community Fundraising Volunteers Senior Officer');
check('charityjob fallback: absolute URL', charityJobs.every(j => /^https:\/\/www\.charityjob\.co\.uk\/jobs\//.test(j.url)), true);

const csjHtml = `<html><body><div class="results">
<a class="new-class" href="/csr/jobs.cgi?jcode=1678123">Caseworker</a>
<a href="https://www.civilservicejobs.service.gov.uk/csr/jobs.cgi?jcode=1679999&foo=1">Administrative Officer</a>
<a href="/csr/jobs.cgi?jcode=1678123">Caseworker</a>
</div></body></html>`;
sandbox.fetchWithFallback = async () => csjHtml;
const csjJobs = await fetchCsjJobs('caseworker', 'Leeds', '10');
check('csj fallback: 2 unique listings', csjJobs.length, 2);
check('csj fallback: title', csjJobs[0]?.title, 'Caseworker');
check('csj fallback: absolute URL', csjJobs[1]?.url, 'https://www.civilservicejobs.service.gov.uk/csr/jobs.cgi?jcode=1679999');

// 15. New boards: markdown relay output.
const totaljobsMd = [
  'Title: Care Assistant Jobs in Leeds - Totaljobs',
  'URL Source: https://www.totaljobs.com/jobs/care-assistant/in-leeds',
  'Markdown Content:',
  '',
  '## [Care Assistant](https://www.totaljobs.com/job/care-assistant/routes-healthcare-north-job108401292)',
  'Routes Healthcare (North)',
  'Carlinghow, Batley (WF17)',
  '\u00a314.24 - 14.24 per hour + 30p per mile mileage',
].join('\n');
const totaljobsMdJobs = parseMarkdownJobListings(totaljobsMd, {
  source: 'Totaljobs', origin: 'https://www.totaljobs.com',
  urlRe: /(?:totaljobs\.com)?\/job\/[a-z0-9-]+\/[a-z0-9-]+-job\d+/i, fallbackLoc: 'Leeds',
});
check('totaljobs markdown: 1 listing parsed', totaljobsMdJobs.length, 1);
check('totaljobs markdown: title extracted', totaljobsMdJobs[0]?.title, 'Care Assistant');
check('totaljobs markdown: company extracted', totaljobsMdJobs[0]?.company, 'Routes Healthcare (North)');
check('totaljobs markdown: pay extracted', /\u00a314\.24/.test(totaljobsMdJobs[0]?.payText || ''), true);

// 15b. CV-Library markdown relay merges company, location and pay into one line.
const cvLibMd = [
  '[Care Assistant](https://www.cv-library.co.uk/job/123/care-assistant)',
  'Bupa Care Homes \u00b7 Leeds, West Yorkshire \u00b7 \u00a312.50 per hour',
  'We are looking for a compassionate care assistant to support residents with daily living, personal care and activities.',
].join('\n');
const cvLibMdJobs = parseMarkdownJobListings(cvLibMd, {
  source: 'CV-Library', origin: 'https://www.cv-library.co.uk',
  urlRe: /(?:cv-library\.co\.uk)?\/job\/\d+/i, fallbackLoc: 'Leeds',
});
check('cv-library markdown: 1 listing parsed', cvLibMdJobs.length, 1);
check('cv-library markdown: company from merged meta row', cvLibMdJobs[0]?.company, 'Bupa Care Homes');
check('cv-library markdown: location from merged meta row', cvLibMdJobs[0]?.location, 'Leeds, West Yorkshire');
check('cv-library markdown: pay from merged meta row', cvLibMdJobs[0]?.payText, '\u00a312.50 per hour');
check('cv-library markdown: description kept', /compassionate care assistant/i.test(cvLibMdJobs[0]?.description || ''), true);
check('cv-library markdown: meta row not left in description', /Bupa Care Homes|12\.50/.test(cvLibMdJobs[0]?.description || ''), false);

// 15c. CV-Library job-page JobPosting values (used to fill thin search cards).
check('ld title: strips by/in/ref suffix', cfTitleFromLd('Production Labourer by 10 Recruitment Ltd in Normanton Ref: 225873746'), 'Production Labourer');
check('ld salary: range with hourly unit', cfSalaryFromLd({'@type': 'MonetaryAmount', currency: 'GBP', value: {minValue: 12.8, maxValue: 14, unitText: 'HOUR'}}), '\u00a312.80 - \u00a314 per hour');
check('ld salary: single value', cfSalaryFromLd({value: {value: 13, unitText: 'HOUR'}}), '\u00a313 per hour');
check('ld salary: thousands separated annually', cfSalaryFromLd({value: {minValue: 32513, maxValue: 35000, unitText: 'YEAR'}}), '\u00a332,513 - \u00a335,000 per year');
check('ld job type: contractor maps to Contract', cfJobTypeFromLd(['CONTRACTOR']), 'Contract');
check('ld job type: multiple values joined', cfJobTypeFromLd(['FULL_TIME', 'PERMANENT']), 'Full time \u00b7 Permanent');

// 16. Location-only fallback relevance filter.
const mixedCharityListings = [
  { title: 'Corporate Partnerships Manager', description: 'Leeds (Hybrid) partnerships fundraising role' },
  { title: 'Care Assistant', description: 'Care home support in Leeds' },
  { title: 'Finance Lead', description: 'Charity finance and accounting' },
  { title: 'Support Worker - care team', description: 'Helping service users with daily living' },
  { title: 'Marketing Officer', description: 'Social media and campaigns' },
];
const fitHits = filterListingsByRoleFit(mixedCharityListings, 'care assistant');
check('role-fit: 2 title hits kept', fitHits.length, 2);
check('role-fit: top hit first', fitHits[0]?.title, 'Care Assistant');
check('role-fit: no keyword hits -> empty', filterListingsByRoleFit(mixedCharityListings, 'quantum physicist').length, 0);
check('role-fit: empty keywords -> empty', filterListingsByRoleFit(mixedCharityListings, '').length, 0);

// 17. CharityJob location-only fallback chain (role search empty -> Locations search -> filtered).
const charityFallbackCalls = [];
sandbox.fetchWithFallback = async (url) => {
  charityFallbackCalls.push(url);
  return charityFallbackCalls.length === 1 ? '<html><body>No jobs matched your criteria</body></html>' : `<html><body><div class="results">
<a class="title" href="/jobs/muslim-aid/care-assistant/1092927">Care Assistant</a>
<a href="https://www.charityjob.co.uk/jobs/oxfam/Trusts-Fundraiser-Manager/1093000">Trusts Fundraiser Manager</a>
<a href="/jobs/getaway-girls/Support-Worker-care/1092835">Support Worker - care team</a>
</div></body></html>`;
};
const charityFallbackJobs = await fetchCharityJobJobs('care assistant', 'Leeds', '10');
check('charity fallback: first pull is the local list, not a keyword guess', charityFallbackCalls[0], 'https://www.charityjob.co.uk/jobs-in-leeds');
check('charity fallback: second page of the local list is pooled', charityFallbackCalls[1], 'https://www.charityjob.co.uk/jobs-in-leeds?page=2');
check('charity fallback: role-relevant listings only', charityFallbackJobs.map(j => j.title).join('|'), 'Care Assistant|Support Worker - care team');
// Detail-page enrichment adds its own fetches, so only count the search URLs themselves.
const charityFallbackSearchCalls = charityFallbackCalls.filter(u => u.startsWith('https://www.charityjob.co.uk/jobs?'));
check('charity fallback: local pool answers the search without any keyword-only call', charityFallbackSearchCalls.filter(u => !u.includes('Locations=') && !u.includes('/jobs-in-')).length, 0);

// 17b. CharityJob location fallback with zero role matches returns nothing rather than unrelated jobs.
const charityNoMatchCalls = [];
sandbox.fetchWithFallback = async (url) => {
  charityNoMatchCalls.push(url);
  return charityNoMatchCalls.length === 1 ? '<html><body>No jobs matched your criteria</body></html>' : `<html><body><div class="results">
<a class="title" href="/jobs/muslim-aid/trusts-fundraiser/1092927">Trusts Fundraiser Manager</a>
<a href="https://www.charityjob.co.uk/jobs/oxfam/finance-lead/1093000">Finance Lead</a>
</div></body></html>`;
};
const charityNoMatchJobs = await fetchCharityJobJobs('customer service advisor', 'LS1 4AP', '20');
check('charity no-match fallback: postcode pool uses the Locations filter', charityNoMatchCalls[0], 'https://www.charityjob.co.uk/jobs?Locations=LS1+4AP');
const charityNoMatchSearchCalls = charityNoMatchCalls.filter(u => u.startsWith('https://www.charityjob.co.uk/jobs?'));
check('charity no-match fallback: never falls back to a nationwide keyword-only list', charityNoMatchSearchCalls.filter(u => u.includes('Keywords=') && !u.includes('Locations=')).length, 0);
check('charity no-match fallback: unrelated local jobs come back flagged, never as matches', charityNoMatchJobs.length > 0 && charityNoMatchJobs.every(j => j._poolOnly === true), true);
check('charity no-match fallback: no advert is passed off as a role match', charityNoMatchJobs.some(j => !j._poolOnly), false);

// 17b2. The location-only pull is categorised by ATS keywords (titles, skills, tools,
// qualifications) rather than by an exact title match, so a differently worded local role survives.
const atsRoleKeywords = atsKeywordsForRole('care assistant');
check('ats keywords: role skills join the set', atsRoleKeywords.keywords.includes('personal care') && atsRoleKeywords.keywords.includes('safeguarding'), true);
check('ats keywords: unrelated skill sets stay out', atsRoleKeywords.keywords.includes('forklift') || atsRoleKeywords.keywords.includes('first aid'), false);
check('ats keywords: neighbouring skill banks stay out', atsKeywordsForRole('care assistant').keywords.includes('customer service'), false);

// The CV lifts an advert's rank but never widens which adverts are admitted.
const atsCvA = { title: 'Day Centre Support Worker', description: 'Personal care and medication support in a residential service, 35 hours a week, training given, immediate start available. You will work with adults with learning disabilities, follow routines and record daily notes accurately on our case system.' };
const atsCvB = { title: 'Housing Support Worker', description: 'Safeguarding and care plan work with vulnerable adults, 35 hours a week, training given, immediate start available. You will join a housing support team, follow safeguarding procedures and keep detailed records of every visit you make.' };
check('ats rank: cv keywords lift the advert they cover', rankListingsByAtsKeywords([atsCvB, atsCvA], 'care assistant', 'Personal care and medication administration').map(j => j.title)[0], 'Day Centre Support Worker');
check('ats rank: without a cv the order is unchanged', rankListingsByAtsKeywords([atsCvB, atsCvA], 'care assistant', '').map(j => j.title)[0], 'Housing Support Worker');

const atsFullAdvert = 'You will deliver personal care, support medication administration and follow safeguarding and care plan processes for adults with learning disabilities in our day centre. Full training is given and the role is 35 hours a week with a rolling rota.';
const atsListings = [
  { title: 'Day Centre Support Worker', description: atsFullAdvert },
  { title: 'Trusts Fundraiser Manager', description: 'Corporate partnerships and trust fundraising.' },
  { title: 'Care Assistant', description: 'Care home role supporting residents with daily living.' },
];
const atsRanked = rankListingsByAtsKeywords(atsListings, 'care assistant', '');
check('ats rank: exact title match first', atsRanked[0]?.title, 'Care Assistant');
check('ats rank: full advert kept on ATS keywords despite a different title', atsRanked.some(j => j.title === 'Day Centre Support Worker'), true);
check('ats rank: unrelated local advert dropped', atsRanked.some(j => j.title === 'Trusts Fundraiser Manager'), false);
check('ats rank: card snippet does not admit on body keywords alone', rankListingsByAtsKeywords([{ title: 'Trusts Fundraiser Manager', description: 'Personal care and medication support' }], 'care assistant', '').length, 0);
check('ats rank: no searched role keeps the local list', rankListingsByAtsKeywords(atsListings, '', '').length, 3);

// 17b3. Same thing through the fetcher: the differently titled local advert answers the search and
// the national keyword URL is never used.
const charityAtsCalls = [];
sandbox.fetchWithFallback = async (url) => {
  charityAtsCalls.push(url);
  return charityAtsCalls.length === 1 ? '<html><body>No jobs matched your criteria</body></html>' : `<html><body><div class="results">
<a class="title" href="/jobs/muslim-aid/support-worker-care/1092927">Support Worker - care team</a>
</div></body></html>`;
};
const charityAtsJobs = await fetchCharityJobJobs('care assistant', 'Leeds', '10');
const charityAtsSearchCalls = charityAtsCalls.filter(u => u.startsWith('https://www.charityjob.co.uk/jobs?'));
check('charity ats fallback: differently titled local role answers the search', charityAtsJobs.map(j => j.title).join('|'), 'Support Worker - care team');
check('charity ats fallback: town pool uses the jobs-in-<town> list', charityAtsCalls[0], 'https://www.charityjob.co.uk/jobs-in-leeds');
check('charity ats fallback: no nationwide keyword-only call', charityAtsSearchCalls.filter(u => !u.includes('Locations=') && !u.includes('/jobs-in-')).length, 0);

// 17b4. A real pool with no keyword match is answered, not emptied: the local jobs come back
// flagged so the card and summary can say they are nearby listings rather than matches.
const charityPoolCalls = [];
sandbox.fetchWithFallback = async (url) => {
  charityPoolCalls.push(url);
  return `<html><body><div class="results">
<a class="title" href="/jobs/oxfam/finance-lead/1093000">Finance Lead</a>
<a href="/jobs/oxfam/marketing-officer/1093001">Marketing Officer</a>
</div></body></html>`;
};
const charityPoolOnly = await fetchCharityJobJobs('care assistant', 'Leeds', '10');
check('charity pool: unrelated local jobs still come back', charityPoolOnly.length > 0, true);
check('charity pool: they are flagged as nearby listings, not matches', charityPoolOnly.every(j => j._poolOnly === true), true);

// 17f. ATS inference: the advert asks for a skill the CV demonstrates through a duty without naming it.
const shopCv = 'Garden centre assistant, 2019 to 2023\n- Operated the till, handled floats and completed end-of-day banking\n- Replenished shelves and counted stock every Friday';
const shopAdvert = 'Requirements: cash handling and stock control. An enhanced DBS check is required.';
const inferredSkills = inferSkillsFromExperience(shopAdvert, shopCv);
check('inference: cash handling inferred from till work', inferredSkills.some(x => x.label === 'cash handling'), true);
check('inference: evidence quoted from the CV line', /till/i.test(inferredSkills.find(x => x.label === 'cash handling')?.evidence || ''), true);
check('inference: stock control inferred from replenishment', inferredSkills.some(x => x.label === 'stock control'), true);
check('inference: nothing inferred when the advert does not ask', inferSkillsFromExperience('Clean driving licence required.', shopCv).length, 0);
check('inference: a skill the CV names outright is not inferred', inferSkillsFromExperience('Cash handling essential.', 'Cash handling on a busy till').length, 0);
check('inference: credentials are never inferred', inferSkillsFromExperience(shopAdvert, 'Worked with vulnerable adults and children').some(x => /dbs|cscs|licen|first aid/i.test(x.label)), false);
// 17g. Nationwide widening keeps on-role adverts that carry the role's ATS keywords, nothing else.
const careDesc = 'Personal care, safeguarding and medication rounds for elderly residents. '.repeat(4);
const widenedPool = [
  { title: 'Care Assistant', company: 'Willow Care', description: careDesc },
  { title: 'Warehouse Operative', company: 'Depot Ltd', description: 'Picking, packing and forklift work on a busy shift. '.repeat(4) },
  { title: 'Care Assistant', company: 'No Detail Ltd', description: 'Friendly team with free parking.' }
];
check('widening: on-role advert with ATS keywords ranks first', atsFilterListings(widenedPool, 'care assistant').map(x => x.company)[0], 'Willow Care');
check('widening: thin market keeps the on-role advert even without a keyword', atsFilterListings([{ title: 'Care Assistant', company: 'X', description: 'Free parking and a friendly team.' }], 'care assistant').length, 1);
check('widening: drops an off-role advert', atsFilterListings([{ title: 'Forklift Driver', company: 'Y', description: 'Warehouse picking and loading. '.repeat(6) }], 'care assistant').length, 0);
check('widening: empty pool returns nothing', atsFilterListings([], 'care assistant').length, 0);
check('widening: runs after the anchor query, not instead of it', /!res\.length && kw && src !== 'charityjob'/.test(html), true);
check('widening: national adverts are marked so the summary can explain them', /_fromWidenedQuery: true/.test(html) && /widenedNote/.test(html), true);

check('inference: safeguarding inferred from vulnerable-adult work', inferSkillsFromExperience('Safeguarding training provided.', 'Worked with vulnerable adults and children').some(x => x.label === 'safeguarding'), true);
// x22 is the double quote, so the source checks below need no quote escaping.
check('inference: UI has a separate inferred chip group', /id=\x22inferredWrap\x22/.test(html) && /id=\x22inferredChips\x22/.test(html), true);
check('inference: analysis result carries inferred into the cards', /inferred: det\.inferred \|\| \[\]/.test(html), true);
// 18. Data safety: the only store is localStorage, so backup, quota visibility and a schema
// version are the difference between a bad afternoon and losing a CV, tracker and documents.
check('data safety: backup download handler exists', /function downloadDataBackup\(\)/.test(html), true);
check('data safety: restore handler validates the file', /async function restoreDataBackup\(input\)/.test(html) && /not a CheckFirst backup/.test(html), true);
check('data safety: storage schema version is stored with the state', /const STORAGE_SCHEMA = 2;/.test(html) && /fixed\._schema = STORAGE_SCHEMA/.test(html), true);
check('data safety: known array keys are repaired on load', /\['tracker', 'savedSearches', 'uploadedJobs', 'recent', 'confirmedGaps'\]/.test(html), true);
check('data safety: settings card offers backup and restore', /id=\x22restoreDataInput\x22/.test(html) && /onclick=\x22downloadDataBackup\(\)\x22/.test(html), true);
check('data safety: quota failure is shown to the user', /updateStorageUsage\(true\)/.test(html), true);
check('a11y: search status and storage line announce politely', /\['liveJobsStatus', 'saveStatus', 'storageUsage'\]/.test(html), true);
check('a11y: visible keyboard focus ring', /:focus-visible \{ outline: 3px solid/.test(html), true);
check('mobile: match grid and button rows stack under 420px', /@media \(max-width: 420px\)/.test(html) && /\.match-grid \{ grid-template-columns: 1fr; \}/.test(html), true);
check('recovery: zero results offers board links and a wider retry', /widenRadiusAndSearch\(\)/.test(html) && /No listings came back for this search/.test(html), true);
check('recovery: widen sets 25 miles then searches again', /sel\.value = '25'/.test(html) && /searchBoard\(document\.getElementById\('searchMode'\)/.test(html), true);
check('tracker: gap answers re-score saved adverts immediately', /async function refreshTrackerScores\(\)/.test(html) && /await refreshTrackerScores\(\)/.test(html), true);
check('saved searches: no false background-watching claim', !/>watching</.test(html) && /no new adverts/.test(html), true);
check('legal: app links privacy, terms and accessibility pages', /href=\x22privacy\.html\x22/.test(html) && /href=\x22terms\.html\x22/.test(html) && /href=\x22accessibility\.html\x22/.test(html), true);
const legalPages = ['public/privacy.html', 'public/terms.html', 'public/accessibility.html'];
check('legal: the linked pages exist where the site serves them', legalPages.every(p => existsSync(p)), true);
check('legal: privacy policy carries store-submission disclosures', existsSync('public/privacy.html') && /Chrome Web Store and app store disclosures/.test(readFileSync('public/privacy.html', 'utf8')), true);
check('launch: GitHub Pages workflow publishes the app and legal pages', existsSync('.github/workflows/pages.yml') && /cp -r public\/\. _site\//.test(readFileSync('.github/workflows/pages.yml', 'utf8')), true);

check('support: diagnostics copies a non-personal snapshot', /function copyDiagnostics\(\)/.test(html) && /userAgent: navigator\.userAgent/.test(html), true);
check('support: delete control is named plainly', /Delete all saved data/.test(html), true);
check('findings: rendered as issue labels, no advert quote in the body', !/class=\x22quote\x22>\x22\$\{esc\(f\.quote\)\}/.test(html) && !/finding-explain">💡/.test(html), true);
check('findings: the quote and explanation survive as a hover title', /esc\(hover\)/.test(html) && /Advert:/.test(html), true);

// 19. Results presentation: counted facets, removable filter chips and a result summary.
check('results: radius ladder reaches 40 and 60 miles', /<option value=\x2240\x22>40 miles<\/option>/.test(html) && /<option value=\x2260\x22>60 miles<\/option>/.test(html), true);
check('results: board options carry counts', /All boards \(\$\{LIVE_JOBS\.length\}\)/.test(html) && /countBySource\[s\]/.test(html), true);
check('results: toggles show how many adverts they affect', /setFacetCount\('fcBlocked'/.test(html) && /id=\x22fcPay\x22/.test(html), true);
check('results: active filters render as removable chips', /function clearLiveFacet\(key\)/.test(html) && /class=\x22facet-chip\x22/.test(html), true);
// 20. Teaching Vacancies: official DfE JSON feed, Open Government Licence, no key.
const tvJson = JSON.stringify({ data: [{ '@type': 'JobPosting', title: 'Teaching Assistant', url: 'https://teaching-vacancies.service.gov.uk/jobs/teaching-assistant-st-marys', datePosted: '2026-12-01', validThrough: '2026-12-20T09:00:00+00:00', employmentType: ['FULL_TIME'], hiringOrganization: { '@type': 'Organization', name: "St Mary's Primary School" }, jobLocation: { address: { addressLocality: 'Leeds', addressRegion: 'Yorkshire and the Humber' } }, description: '<p>Support pupils in class</p>' }] });
const tvJobs = parseTeachingVacanciesJobs(tvJson, 'Leeds');
check('schools: parses the official Teaching Vacancies JSON', tvJobs.length, 1);
check('schools: keeps the employer', /Mary/.test(tvJobs[0].company), true);
check('schools: keeps the place', /Leeds/.test(tvJobs[0].location), true);
check('schools: keeps a closing date', Boolean(tvJobs[0].closingDate), true);
check('schools: strips HTML from the description', /<p>/.test(tvJobs[0].description), false);
check('schools: ignores a blocked or non-JSON response', parseTeachingVacanciesJobs('<html>blocked</html>', 'Leeds').length, 0);
check('schools: adverts naming the searched town come first', preferLocalListings([{ title: 'TA', location: 'Croydon, London' }, { title: 'TA', location: 'Leeds, Yorkshire' }], 'Leeds')[0].location, 'Leeds, Yorkshire');
check('schools: no location keeps the original order', preferLocalListings([{ title: 'A', location: 'Croydon' }, { title: 'B', location: 'Leeds' }], '')[0].title, 'A');

// 21. Reed official API behind the local key field (Adzuna ruled out on cost).
const reedApiJson = JSON.stringify({ results: [{ jobId: 51234567, employerName: 'Bluebird Care', jobTitle: 'Care Assistant', locationName: 'Leeds', minimumSalary: 12.5, maximumSalary: 14, salaryType: 'per hour', fullTime: true, partTime: true, permanent: true, contract: false, temp: false, date: '2026-12-05T10:00:00Z', expirationDate: '2027-01-04T00:00:00Z', jobUrl: 'https://www.reed.co.uk/jobs/care-assistant/51234567', jobDescription: '<p>Personal care and medication</p>' }] });
const reedApiJobs = parseReedApiJson(reedApiJson, 'Leeds');
check('reed api: parses a result', reedApiJobs.length, 1);
check('reed api: keeps employer and place', `${reedApiJobs[0].company}|${reedApiJobs[0].location}`, 'Bluebird Care|Leeds');
check('reed api: formats the salary band', /£12\.50 - £14\.00 per hour/.test(reedApiJobs[0].salary), true);
check('reed api: keeps contract types', /Full-time/.test(reedApiJobs[0].jobType) && /Permanent/.test(reedApiJobs[0].jobType), true);
check('reed api: keeps the closing date', Boolean(reedApiJobs[0].closingDate), true);
check('reed api: strips HTML from the advert', /<p>/.test(reedApiJobs[0].description), false);
check('reed api: ignores a bad response', parseReedApiJson('<html>401</html>', 'Leeds').length, 0);
check('reed api: key needs a proxy and never goes to a third-party relay', /if \(!key \|\| !base\) return \[\];/.test(html) && /'x-reed-key': key/.test(html) && /id=\x22reedApiKey\x22/.test(html), true);

check('schools: registered as a search source and a board button', /'schools'\]/.test(html) && /id=\x22btnSchools\x22/.test(html) && /fetchTeachingVacanciesJobs/.test(html), true);

check('cv noise: a career break heading is not a job title', stripRoleNoise('Career Break Labouring'), 'Labouring');
check('cv noise: a career gap with a separator keeps the role', stripRoleNoise('Career gap - retail assistant'), 'retail assistant');
check('cv noise: a real title is left alone', stripRoleNoise('Customer Service Advisor'), 'Customer Service Advisor');
check('geocode: a country is never geocoded as a town', /A country is not a place/.test(html) && /united kingdom/.test(html), true);

check('geocode: a county-qualified town falls back to the town name', /q\.split\(','\)\[0\]\.trim\(\)/.test(html), true);
check('geocode: OpenStreetMap backs up postcodes.io', /nominatim\.openstreetmap\.org\/search/.test(html), true);
check('geocode: a failed lookup is retried, never cached for the session', !/GEO_CACHE\[key\] = null/.test(html) && /GEO_FAIL_MS = 60000/.test(html), true);

check('results: default view shows twelve cards, not eight', /const LIMIT = 12;/.test(html), true);
check('results: summary says how many of the total are shown', /· showing \$\{shown\.length\}/.test(html), true);

check('results: summary shows count, sort and advertised pay range', /live-results-summary/.test(html) && /hr advertised/.test(html), true);

check('dedupe: career-upgrade note is defined once', /function careerUpgradeNote\(steps\)/.test(html) && !/const upNote = upgradePlan\.steps\.length/.test(html), true);
check('dedupe: one wording for the proxy action', !/Open 2-minute Cloudflare proxy setup/.test(html) && (html.match(/\(2 minutes\)<\/button>/g) || []).length >= 1, true);
check('dedupe: the onboarding step no longer repeats the privacy claim', !/it stays in your browser/.test(html), true);

check('ats coverage: readout counts proven, inferred and missing', /ATS coverage: your documents name/.test(html) && /id=\x22atsCoverage\x22/.test(html), true);

check('privacy: in-app note says data stays in the browser', /Your data stays here/.test(html), true);
check('privacy: never-claim list names the credentials', /Licences, DBS, CSCS, SIA, first aid, degrees and certificates are never inferred/.test(html), true);

check('inference: documents receive the inferred list', /inferred: det\.inferred \}/.test(html), true);

// 17c. CV-Library location fallback with zero role matches still shows location listings.
const cvNoMatchCalls = [];
sandbox.fetchWithFallback = async (url) => {
  cvNoMatchCalls.push(url);
  return cvNoMatchCalls.length < 3 ? '' : `<html><body><div class="results">
<a class="title" href="/job/11112222">Trusts Fundraiser Manager</a>
<a href="https://www.cv-library.co.uk/job/33334444/finance-lead">Finance Lead</a>
</div></body></html>`;
};
const cvNoMatchJobs = await fetchCvLibraryJobs('customer service advisor', 'Leeds', '10');
check('cvlib no-match fallback: shows location listings anyway', cvNoMatchJobs.length, 2);

// 18. CV-Library location-only third attempt is role-filtered too.
const cvLocationCalls = [];
sandbox.fetchWithFallback = async (url) => {
  cvLocationCalls.push(url);
  return cvLocationCalls.length < 3 ? '' : `<html><body><div class="results">
<a class="title" href="/job/11112222">Kitchen Porter</a>
<a href="https://www.cv-library.co.uk/job/33334444/sous-chef">Sous Chef</a>
</div></body></html>`;
};
const cvLocationJobs = await fetchCvLibraryJobs('kitchen porter', 'Leeds', '10');
check('cvlib location fallback: 1 relevant listing', cvLocationJobs.length, 1);
check('cvlib location fallback: kept title', cvLocationJobs[0]?.title, 'Kitchen Porter');

// 19. Source interleaving preserves per-source order.
const mixed = [
  { source: 'Reed', title: 'R1' },
  { source: 'Reed', title: 'R2' },
  { source: 'NHS Jobs', title: 'N1' },
  { source: 'NHS Jobs', title: 'N2' },
  { source: 'Totaljobs', title: 'T1' },
];
const interleaved = interleaveBySource(mixed);
check('interleave: sources alternate', interleaved.map(j => j.title).join(','), 'R1,N1,T1,R2,N2');
check('interleave: keeps all items', interleaved.length, 5);

// 20. Card snippet builder: meta stripping + sentence-safe truncation.
check('snippet: strips title/company/location head', buildCardSnippet('Care Assistant\nHelping Hands\nLocation: Leeds\n\u00a311.50 an hour\nYou will support residents with personal care.', 'Care Assistant', 'Helping Hands').startsWith('You will support residents'), true);
check('snippet: cuts at sentence boundary', buildCardSnippet('x'.repeat(120) + '. The role involves caring for residents in their own homes with dignity and respect always.', 'J', 'C'), `${'x'.repeat(120)}.`);
check('snippet: word boundary + ellipsis when no sentence', /\u2026$/.test(buildCardSnippet('a '.repeat(120), 'J', 'C')), true);
check('snippet: short description untouched', buildCardSnippet('Great care team role.', 'J', 'C'), 'Great care team role.');
check('snippet: empty description', buildCardSnippet('', 'J', 'C'), '');

// 21. Main duties & advert digest extraction: importance ranking, more info, fluff filtering.
const sampleAdvert = [
  'Join our friendly team for an exciting opportunity with great benefits and free parking!',
  'Main Duties & Responsibilities:',
  'Daily tasks',
  '- Supporting residents with personal care, mobility, and meal preparation in a 40-bed home',
  '- Recording daily care notes accurately and administering medication safely under supervision',
  '- Liaising with nurses, families, and GP surgeries regarding resident wellbeing',
  '- Answering incoming phone calls and welcoming visitors to the care home',
  '- Maintaining high standards of infection control, hygiene, and COSHH compliance',
  '- Preparing hot drinks and snacks during morning and afternoon shifts',
  '- Assisting with laundry, linen changes, and keeping resident rooms tidy',
  '- Completing mandatory manual handling and safeguarding checks on every shift',
  '- Coordinating social activities and outings for residents',
  '- Reporting any equipment faults or safety hazards to the shift supervisor',
  'Person Specification:',
  '- Enhanced DBS check required for this role',
  '- Full UK driving licence and access to a vehicle is essential',
  '- NVQ Level 2 in Health and Social Care or equivalent experience',
  'Benefits:',
  '- Generous holiday allowance and cycle to work scheme',
].join('\n');
const digestRes = extractAdvertDigest(sampleAdvert);
check('digest: keeps up to 10 duties despite short subheading', digestRes.duties.length, 10);
check('digest: excludes marketing fluff', digestRes.duties.some(d => /exciting opportunity|cycle to work/i.test(d)), false);
check('digest: extracts key requirements separately', digestRes.requirements.length, 3);
check('digest: requirement includes DBS or driving licence', digestRes.requirements.some(r => /DBS|driving licence/i.test(r)), true);
const proseAdvert = 'About the role: Delivering parcels to residential customers across Leeds using a company van. Completing daily vehicle safety checks and maintaining handheld scanner records. Previous multi-drop delivery experience and a full UK driving licence required.';
const proseDigest = extractAdvertDigest(proseAdvert);
check('digest prose: captures unbulleted action duties', proseDigest.duties.length >= 2, true);
check('digest prose: captures inline requirement', proseDigest.requirements.some(r => /driving licence/i.test(r)), true);
check('extractMainDuties: returns duties array', extractMainDuties(proseAdvert).length >= 2, true);

// 21b. Board section labels and repeated titles are not the advert itself.
check('lead-in: strips title-case "The Role" prefix', stripAdvertLeadIns('The Role We are looking for a Paid Social Media Specialist to join our team.', { title: 'Paid Social Media Specialist' }), 'We are looking for a Paid Social Media Specialist to join our team.');
check('lead-in: strips "Job description:" label', stripAdvertLeadIns('Job description: We need a driver for our Leeds depot.', {}), 'We need a driver for our Leeds depot.');
check('lead-in: drops a repeated job title', stripAdvertLeadIns('Care Assistant\nWe support residents with personal care.', { title: 'Care Assistant' }), 'We support residents with personal care.');
check('lead-in: keeps real prose starting \'The role of\'', stripAdvertLeadIns('The role of the carer is varied and rewarding.', {}), 'The role of the carer is varied and rewarding.');
const payDigest = extractAdvertDigest('Care Assistant\n£12.50 per hour, full time\n\nRequirements: experience of caring for older people.');
check('digest: pay line stays out of the requirements list', payDigest.requirements.some(r => /per hour|full time/i.test(r)), false);
check('digest: decimal pay is not truncated to "50 per hour"', [...payDigest.duties, ...payDigest.requirements].some(t => /(?:^|\s)50 per hour/i.test(t)), false);

// 22. Job description structuring & clean field separation (DWP wall-of-text + short cards + payText guard).
const dwpWallText = 'Job Title: Cleaning SupervisorRate of Pay: £13.52 Per HourContract: Permanent Type of Employment: Part TimeHours: 15 Hours Per WeekLocation: Riverside Primary School, Mill Lane, Leeds, West Yorkshire, England, LS10 4PU Job Information Deliver excellent service standards for the delivery of routine planned and periodic cleaning for a Mitie customer. Ensure the contract service delivery is of a high standard, meeting all SLA agreements whilst adhering to the cleaning schedules. Main Duties -Undertake successfully all training required to deliver the cleaning role. -Work within a team and under their own initiative. -Adhere to all Mitie Quality, Safety, Health and Environmental policies and procedures.';
const dwpNormalized = normalizeScrapedJobItem({
  source: 'DWP Work Hub',
  title: 'Cleaning supervisor',
  company: 'Mitie',
  location: 'LS1 4AP',
  description: dwpWallText,
});
check('job desc norm: extracts full address into location field', /Riverside Primary School.*LS10 4PU/.test(dwpNormalized.location), true);
check('job desc norm: extracts salary cleanly', dwpNormalized.salary, '£13.52 Per Hour');
check('job desc norm: extracts contract & hours into jobType', /Permanent/.test(dwpNormalized.jobType) && /Part-time/.test(dwpNormalized.jobType) && /15 hrs\/wk/.test(dwpNormalized.jobType), true);
check('job desc norm: strips Location/Rate of Pay/Hours from description', /Location:|Rate of Pay:|Job Title:|15 Hours Per Week|LS10 4PU/.test(dwpNormalized.description), false);
const dwpSecs = structureJobDescription(dwpNormalized.description, dwpNormalized.title, dwpNormalized.company);
check('job desc: renders clean Overview + Main Duties without Role Details box', dwpSecs.map(s => s.key).join(','), 'overview,duties');
check('job desc: splits inline -Undertake/-Work/-Adhere bullets', dwpSecs.find(s => s.key === 'duties')?.items.length, 3);
const dwpHtmlOut = formatJobCardDescriptionHtml(dwpNormalized.description, dwpNormalized.title, dwpNormalized.company);
check('job desc html: renders bullet lists (<ul><li>) and overview paragraph', dwpHtmlOut.includes('<ul class="jdesc-list"><li>') && dwpHtmlOut.includes('jdesc-para'), true);

const shortCharityText = 'Location: LS1 4AP Top job Closing in 2 days Mental Health Advisor South East London Mind, Bromley (On-site) Supporting clients with mental health recovery across Bromley. Enhanced DBS check required.';
const charityNorm = normalizeScrapedJobItem({
  source: 'CharityJob',
  title: 'Mental Health Advisor',
  company: 'South East London Mind, Bromley (On-site)',
  location: 'LS1 4AP',
  description: shortCharityText,
});
check('short job norm: splits company, location, jobType, closingDate cleanly', charityNorm.company === 'South East London Mind' && charityNorm.location === 'Bromley' && charityNorm.jobType === 'On-site' && /Closing in 2 days/i.test(charityNorm.closingDate), true);
check('short job norm: removes Location:/Top job/Closing prefix from description', /^Supporting clients with mental health recovery/i.test(charityNorm.description), true);
const charitySecs = structureJobDescription(charityNorm.description, charityNorm.title, charityNorm.company);
check('short job desc: extracts clean duties + reqs without details box', !charitySecs.some(s => s.key === 'details') && charitySecs.some(s => s.key === 'duties') && charitySecs.some(s => s.key === 'reqs'), true);

const dwpLongMd = [
  '## [Cleaning supervisor](https://www.jobs.service.gov.uk/jobs/6b001aef834a07ae16fbf0c6)',
  'Mitie - LS1 4AP',
  dwpWallText,
].join('\n');
const dwpLongMdJobs = parseMarkdownJobListings(dwpLongMd, {
  source: 'DWP Work Hub', origin: 'https://www.jobs.service.gov.uk',
  urlRe: /(?:jobs\.service\.gov\.uk)?\/jobs\/[0-9a-f]{12,}/i, fallbackLoc: 'LS1 4AP',
});
check('markdown pay guard: payText does not swallow whole description', (dwpLongMdJobs[0]?.payText || '').length <= 70, true);
check('markdown pay guard: concise pay extracted', /£13\.52/.test(dwpLongMdJobs[0]?.payText || ''), true);

// 23. DWP boilerplate filtering & non-destructive overflow collapse on long cards.
const dwpBoilerplateAndLongText = [
  'Job Title: Administrative Officer',
  'Rate of Pay: £26,500 per annum',
  'Contract: Permanent',
  'Hours: 37 Hours Per Week',
  'Location: Leeds Hub, 7-8 Wellington Place, Leeds, LS1 4AP',
  'Job Information',
  'Provide front-line administrative and customer casework support within a busy public service team.',
  'We are an Equal Opportunities Employer and Disability Confident Employer committed to diversity.',
  'Main Duties',
  '- Process customer applications accurately using internal case management systems.',
  '- Respond to telephone and written enquiries within agreed SLA targets.',
  '- Maintain accurate electronic records and escalate complex compliance cases.',
  '- Prepare weekly performance summaries and team rota spreadsheets.',
  '- Support onboarding and training of new administrative staff.',
  'Requirements',
  '- Strong written communication and MS Excel skills required.',
  '- Basic DBS check required before appointment.',
  'Civil Service Code',
  'All civil servants are expected to uphold honesty, integrity, objectivity and impartiality.',
  'Guaranteed Interview Scheme applies for eligible disabled applicants.',
  'Strictly no recruitment agencies please.',
].join('\n');
const longSecs = structureJobDescription(dwpBoilerplateAndLongText, 'Administrative Officer', 'DWP');
const longAllText = longSecs.flatMap(s => s.items.map(i => i.text)).join(' ');
check('boilerplate strip: removes equal-ops, agency & Civil Service Code section', /Equal Opportunities|Disability Confident|Strictly no recruitment|Civil Service Code|honesty, integrity/i.test(longAllText), false);
check('boilerplate strip: keeps real duties & DBS requirement', longSecs.find(s => s.key === 'duties')?.items.length === 5 && /Basic DBS check/i.test(longAllText), true);

const longCardHtml = formatJobCardDescriptionHtml(dwpBoilerplateAndLongText, 'Administrative Officer', 'DWP');
check('overflow collapse: renders a per-card Show remaining toggle on long cards', longCardHtml.includes('class="job-card-more"') && longCardHtml.includes('jdesc-clamp'), true);
check('overflow collapse: preserves all duties & reqs without truncation', longCardHtml.includes('Support onboarding and training') && longCardHtml.includes('Basic DBS check required'), true);

const shortOnlyCardHtml = formatJobCardDescriptionHtml(shortCharityText, 'Mental Health Advisor', 'South East London Mind');
check('overflow collapse: concise cards keep the same toggle for equal heights', shortOnlyCardHtml.includes('class="job-card-more"'), true);

// 24. Proxy allowlist parity, manual redirect enforcement, extension parity & live triage wiring.
const serverSrc = readFileSync(path.join(root, 'server.ts'), 'utf8');
const workerSrc = readFileSync(path.join(root, 'cloudflare-worker/worker.js'), 'utf8');
const extManifest = readFileSync(path.join(root, 'checkfirst-extension/manifest.json'), 'utf8');
const extExtractor = readFileSync(path.join(root, 'checkfirst-extension/extractor.js'), 'utf8');

const extractHosts = (src, pattern) => {
  const m = src.match(pattern);
  if (!m) return [];
  return Array.from(m[1].matchAll(/'([^']+)'/g), x => x[1]).sort();
};
const serverHosts = extractHosts(serverSrc, /ALLOWED_PROXY_HOSTS\s*=\s*new Set<string>\(\[([\s\S]*?)\]\)/);
const workerHosts = extractHosts(workerSrc, /ALLOWED_HOSTS\s*=\s*new Set\(\[([\s\S]*?)\]\)/);
const guideWorkerMatch = html.match(/id="workerCodePre">([\s\S]*?)<\/pre>/);
const guideHosts = guideWorkerMatch ? extractHosts(guideWorkerMatch[1], /ALLOWED_HOSTS\s*=\s*new Set\(\[([\s\S]*?)\]\)/) : [];

check('proxy security: server and worker share identical host allowlist', serverHosts.length > 10 && JSON.stringify(serverHosts) === JSON.stringify(workerHosts), true);
check('proxy security: inline worker guide snippet matches server allowlist', JSON.stringify(serverHosts) === JSON.stringify(guideHosts), true);
check('proxy security: manual redirect enforcement in server, worker, and guide', /redirect:\s*'manual'/.test(serverSrc) && /redirect:\s*'manual'/.test(workerSrc) && /redirect:\s*'manual'/.test(guideWorkerMatch?.[1] || ''), true);

const extMetaLine = (extExtractor.split('\n').find(l => l.trim().startsWith('const GENERIC_JOB_META_RE =')) || '').trim();
check('extension parity: GENERIC_JOB_META_RE matches index.html', Boolean(metaLine) && extMetaLine === metaLine.trim(), true);
check('extension parity: retired findajob.dwp.gov.uk removed from manifest and extractor', !extManifest.includes('findajob.dwp.gov.uk') && !extExtractor.includes('findajob.dwp.gov.uk'), true);
check('live UX wiring: session cache, board/pay filters, full fetch & live gap re-eval present', /LIVE_JOBS_SESSION_KEY/.test(inlineScript) && /liveJobsBoardFilter/.test(html) && /liveJobsPayOnly/.test(html) && /function fetchFullSelectedAdvert/.test(inlineScript) && /function reEvaluateLiveJobs/.test(inlineScript), true);

// 24b. Card order and ownership. The filters card sits above the CV card so the ticks are next
// to the search box, but moving it once carried the API-key and proxy settings up with it and no
// test noticed. These lock the order, the 1-2-3 numbering and which card owns which controls.
const cardStart = (name) => html.indexOf(`card ${name}`);
const cardOrder = ['constraints-card', 'cv-card', 'advert-card', 'settings-card'].map(cardStart);
check('layout: filters, CV, adverts then settings in DOM order', cardOrder.every((idx, i) => idx > 0 && (i === 0 || idx > cardOrder[i - 1])), true);
check('layout: step badges read 1 filters, 2 CV, 3 adverts', [/step-num">1<\/span> Job &amp; Commute Filters/, /step-num">2<\/span> Your CV Details/, /step-num">3<\/span> Add \/ Check Specific Adverts/].every(re => re.test(html)), true);

const filtersCard = html.slice(cardStart('constraints-card'), cardStart('cv-card'));
const settingsCard = html.slice(cardStart('settings-card'), html.indexOf('</section>', cardStart('settings-card')));
check('layout: filters card holds only filter controls', /id="c-noDrive"/.test(filtersCard) && !/id="geminiKey"|id="proxyUrl"|id="workerCodePre"|onclick="resetAll\(\)"/.test(filtersCard), true);
check('layout: settings card owns the AI key, proxy guide and clear-data button', /id="geminiKey"/.test(settingsCard) && /id="proxyUrl"/.test(settingsCard) && /id="workerCodePre"/.test(settingsCard) && /onclick="resetAll\(\)"/.test(settingsCard), true);
check('layout: settings controls exist exactly once', ['geminiKey', 'proxyUrl', 'proxyGuideDetails', 'saveStatus'].every(id => (html.match(new RegExp(`id="${id}"`, 'g')) || []).length === 1), true);
check('layout: quick-start guide follows the same 1-2-3', /qs-num">1<\/span><div><strong>Set your filters/.test(html) && /qs-num">2<\/span><div><strong>Add your CV/.test(html) && /qs-num">3<\/span><div><strong>Add an advert and hit Check/.test(html), true);

const openProxySrc = (inlineScript.match(/function openProxyGuide\(\)\s*\{[\s\S]*?\n\}/) || [''])[0];
check('layout: proxy guide opens from the settings card', /proxyGuideDetails/.test(openProxySrc) && /settingsCard/.test(openProxySrc) && !/toggleSection\('constraints'/.test(openProxySrc), true);

// 25. Strict field mapping, JSON-LD fallback (CV-Library & multi-board), zero location bleed, empty description placeholder.
const cvJsonLdHtml = `<html><head><script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  itemListElement: [
    {
      '@type': 'ListItem',
      position: 1,
      item: {
        '@type': 'JobPosting',
        title: 'Warehouse Operative',
        url: 'https://www.cv-library.co.uk/job/99887766/warehouse-operative',
        datePosted: '2026-12-01',
        validThrough: '2026-12-30',
        employmentType: ['FULL_TIME', 'PERMANENT'],
        hiringOrganization: { '@type': 'Organization', name: 'Apex Logistics Ltd' },
        jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Leeds', addressRegion: 'West Yorkshire', postalCode: 'LS1 1AA' } },
        baseSalary: { '@type': 'MonetaryAmount', value: { minValue: 13.25, maxValue: 14.5, unitText: 'HOUR' } },
        description: '<p>Picking and packing customer orders accurately in our Leeds distribution hub.</p><ul><li>Operate handheld scanners safely</li><li>Maintain a clean warehouse floor</li></ul><p>Valid forklift licence is desirable.</p>'
      }
    }
  ]
})}</script></head><body></body></html>`;
sandbox.fetchWithFallback = async () => cvJsonLdHtml;
const cvLdJobs = await fetchCvLibraryJobs('warehouse', 'Leeds', '10');
check('cvlib JSON-LD: 1 listing recovered when DOM selectors absent', cvLdJobs.length, 1);
check('cvlib JSON-LD: maps title', cvLdJobs[0]?.title, 'Warehouse Operative');
check('cvlib JSON-LD: maps company', cvLdJobs[0]?.company, 'Apex Logistics Ltd');
check('cvlib JSON-LD: maps location cleanly', cvLdJobs[0]?.location, 'Leeds, West Yorkshire, LS1 1AA');
check('cvlib JSON-LD: maps salary cleanly', cvLdJobs[0]?.salary, '\u00a313.25 - \u00a314.5 per hour');
check('cvlib JSON-LD: maps jobType cleanly', cvLdJobs[0]?.jobType, 'Full-time \u00b7 Permanent');
check('cvlib JSON-LD: maps postedDate & closingDate', cvLdJobs[0]?.postedDate === '1 Dec 2026' && cvLdJobs[0]?.closingDate === '30 Dec 2026', true);
check('cvlib JSON-LD: formats body without HTML tags', /Picking and packing customer orders/.test(cvLdJobs[0]?.description || '') && !/<p>|<li>/.test(cvLdJobs[0]?.description || ''), true);

const nhsJsonLdHtml = `<html><head><script type="application/ld+json">${JSON.stringify({
  '@type': 'JobPosting',
  title: 'Healthcare Assistant',
  url: '/candidate/jobadvert/C9999-26-1001',
  datePosted: '2026-12-03',
  employmentType: 'PART_TIME',
  hiringOrganization: { name: 'Leeds Teaching Hospitals NHS Trust' },
  jobLocation: { address: { addressLocality: 'Leeds', postalCode: 'LS1 3EX' } },
  baseSalary: { value: { minValue: 24500, unitText: 'YEAR' } },
  description: '<p>Delivering compassionate bedside patient care on acute medical wards.</p>'
})}</script></head><body></body></html>`;
sandbox.fetchWithFallback = async () => nhsJsonLdHtml;
const nhsLdJobs = await fetchNhsJobs('healthcare', 'Leeds', '10');
check('nhs JSON-LD fallback: recovers full JobPosting', nhsLdJobs.length === 1 && nhsLdJobs[0]?.company === 'Leeds Teaching Hospitals NHS Trust' && nhsLdJobs[0]?.location === 'Leeds, LS1 3EX', true);
check('nhs JSON-LD fallback: salary formatted per annum', nhsLdJobs[0]?.salary, '\u00a324,500 per annum');

const anchorContextHtml = `<html><body><ul>
  <li>
    <h3><a href="/job/55443322">Customer Service Coordinator</a></h3>
    <div>Employer: Oakwood Care · Location: Sevenoaks, TN13 1AB · £13.80 per hour · Permanent · Posted 2 days ago</div>
    <p>Handling incoming family enquiries, scheduling care visits, and keeping CRM records up to date.</p>
  </li>
</ul></body></html>`;
sandbox.fetchWithFallback = async () => anchorContextHtml;
const cvAnchorJobs = await fetchCvLibraryJobs('customer service', 'Sevenoaks', '10');
check('cvlib anchor fallback: extracts company, location, salary, jobType, postedDate', cvAnchorJobs.length === 1 && cvAnchorJobs[0]?.company === 'Oakwood Care' && cvAnchorJobs[0]?.location === 'Sevenoaks, TN13 1AB' && cvAnchorJobs[0]?.salary === '\u00a313.80 per hour' && /Permanent/.test(cvAnchorJobs[0]?.jobType) && /2 days ago/i.test(cvAnchorJobs[0]?.postedDate), true);
check('cvlib anchor fallback: description excludes location/salary/posted metadata lines', /Handling incoming family enquiries/.test(cvAnchorJobs[0]?.description || '') && !/Location:|Sevenoaks, TN13 1AB|Employer:|Posted 2 days ago/.test(cvAnchorJobs[0]?.description || ''), true);

const emptyCardHtml = formatJobCardDescriptionHtml('', 'Administrative Assistant', 'Kent County Council');
check('empty card html: renders clean muted fallback notice', emptyCardHtml.includes('jdesc-empty') && emptyCardHtml.includes('full advert details'), true);
check('empty card html: keeps the expand control', emptyCardHtml.includes('class="job-card-more"'), true);

const analysisTxt = buildAdvertAnalysisText(dwpNormalized);
check('analysis text: preserves extracted location/salary/jobType for runCheck even though description is clean', /Location:\s*Riverside Primary School/.test(analysisTxt) && /Salary:\s*\u00a313\.52 Per Hour/.test(analysisTxt) && /Contract:\s*Permanent/.test(analysisTxt), true);

console.log(failures === 0 ? '\nAll smoke tests passed.' : `\n${failures} smoke test(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
