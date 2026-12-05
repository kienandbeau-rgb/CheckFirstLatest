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
const parserBlock = segment('function isMarkdownRelayText', 'async function fetchDwpJobs');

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
check('dwp: normalized keywords', buildExternalUrl('dwp', 'office admin / receptionist', 'Leeds', '10', 'any'),
  'https://findajob.dwp.gov.uk/search?q=office+admin&w=Leeds&d=10');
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

console.log(failures === 0 ? '\nAll smoke tests passed.' : `\n${failures} smoke test(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
