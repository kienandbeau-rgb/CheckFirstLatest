import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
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
const queryBlock = segment('const QUERY_FLUFF_RE', 'const DEFAULT_PROXY_URL');
const parserBlock = segment('function isMarkdownRelayText', 'async function evaluateListingForCard');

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
vm.runInContext(`${metaLine}\n${queryBlock}\n${parserBlock}`, sandbox);

const {
  normalizeSearchKeywords,
  slugifyForBoard,
  buildExternalUrl,
  isBotBlockHtml,
  isServiceDownHtml,
  isMarkdownRelayText,
  parseMarkdownJobListings,
  fetchReedJobs,
  fetchCvLibraryJobs,
  fetchDwpJobs,
  fetchTotaljobsJobs,
  fetchJobsiteJobs,
  fetchCharityJobJobs,
  fetchCsjJobs,
  filterListingsByRoleFit,
  interleaveBySource,
  buildCardSnippet,
} = sandbox;

// 3. normalizeSearchKeywords: raw/weird role strings -> core 1-3 word keywords.
check('normal: clean role untouched', normalizeSearchKeywords('Customer Service Advisor'), 'Customer Service Advisor');
check('normal: brackets + dash suffix stripped', normalizeSearchKeywords('Senior Care Assistant (Nights) - Bupa Care Homes'), 'Care Assistant');
check('normal: comma + postcode stripped', normalizeSearchKeywords('Kitchen Porter, Leeds LS6 2BG'), 'Kitchen Porter');
check('normal: slash alternatives keep first', normalizeSearchKeywords('office admin / receptionist'), 'office admin');
check('normal: pipe separators keep first', normalizeSearchKeywords('Warehouse Operative | Nights | ASDA'), 'Warehouse Operative');
check('normal: digits dropped, 3-word cap', normalizeSearchKeywords('HGV Class 2 Driver'), 'HGV Class Driver');
check('normal: trailing "in <town>" stripped', normalizeSearchKeywords('Care Assistant in Tonbridge'), 'Care Assistant');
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
check('dwp card: pay extracted', dwpCard?.payText, '\u00a313 to \u00a313 an hour');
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
check('dwp markdown: company extracted', dwpMdJobs[0]?.company, 'Mash Care - Bradford');
check('dwp markdown: pay extracted', dwpMdJobs[0]?.payText, '\u00a313 to \u00a313 an hour');
check('dwp markdown: type-badges line not used as location', dwpMdJobs[0]?.location, 'Leeds');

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
<a class="new-class" href="/job/care-assistant/routes-healthcare-north-job108401292">Care Assistant</a>
<a href="https://www.totaljobs.com/job/care-assistant-days/care-uk-job108340336">Care Assistant days</a>
<a href="/job/care-assistant/routes-healthcare-north-job108401292">Care Assistant</a>
</div></body></html>`;
sandbox.fetchWithFallback = async () => totaljobsHtml;
const totaljobsJobs = await fetchTotaljobsJobs('care assistant', 'Leeds', '10');
check('totaljobs fallback: 2 unique listings', totaljobsJobs.length, 2);
check('totaljobs fallback: title', totaljobsJobs[0]?.title, 'Care Assistant');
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
check('charityjob fallback: 2 listings', charityJobs.length, 2);
check('charityjob fallback: title', charityJobs[0]?.title, 'Community Fundraising Volunteers Senior Officer');
check('charityjob fallback: absolute URL', charityJobs[1]?.url, 'https://www.charityjob.co.uk/jobs/oxfam/Trusts-Fundraiser-Manager/1093000');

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
check('charity fallback: second attempt uses Locations-only URL', charityFallbackCalls[1], 'https://www.charityjob.co.uk/jobs?Locations=Leeds');
check('charity fallback: role-relevant listings only', charityFallbackJobs.map(j => j.title).join('|'), 'Care Assistant|Support Worker - care team');

// 17b. CharityJob location fallback with zero role matches still shows location listings.
const charityNoMatchCalls = [];
sandbox.fetchWithFallback = async (url) => {
  charityNoMatchCalls.push(url);
  return charityNoMatchCalls.length === 1 ? '<html><body>No jobs matched your criteria</body></html>' : `<html><body><div class="results">
<a class="title" href="/jobs/muslim-aid/trusts-fundraiser/1092927">Trusts Fundraiser Manager</a>
<a href="https://www.charityjob.co.uk/jobs/oxfam/finance-lead/1093000">Finance Lead</a>
</div></body></html>`;
};
const charityNoMatchJobs = await fetchCharityJobJobs('customer service advisor', 'TN9 2BN', '20');
check('charity no-match fallback: second attempt uses Locations-only URL', charityNoMatchCalls[1], 'https://www.charityjob.co.uk/jobs?Locations=TN9+2BN');
check('charity no-match fallback: shows location listings anyway', charityNoMatchJobs.length, 2);
check('charity no-match fallback: first listing title', charityNoMatchJobs[0]?.title, 'Trusts Fundraiser Manager');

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

console.log(failures === 0 ? '\nAll smoke tests passed.' : `\n${failures} smoke test(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
