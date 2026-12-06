# CheckFirst — Engineering Handover

Engineering reference for the CheckFirst UK job finder. For the commercial side see `BUSINESS_CHECKFIRST.md`; for a quick overview see the root `README.md`.

## What the project is

A £0-budget, privacy-first UK job-hunt web app: live job-board search, automatic dealbreaker/scam checking of every advert, an honest CV-fit score, an application tracker, and tailored CV/cover-letter/supporting-statement/interview-prep generation that **never invents anything**.

Goals, in priority order:
1. **Zero fabrication** — documents may only use facts literally present in the user's CV/extras/advert.
2. **Privacy** — everything user-specific lives in browser `localStorage`; no accounts, no server DB, no analytics.
3. **£0 to run** — static single-file app + free-tier proxies; no paid APIs.
4. **Universal UK-trap coverage** — zero-hours, commission-only, unpaid trials, split shifts, hidden pay, scams always flag; user toggles only personal constraints (driving, CSCS, DBS, weekends, shift windows, minimum pay).

## Files

- `index.html` (~5,100 lines) — the entire product in one file with one inline `<script>` (starts ~line 764). Standalone: works from disk, static hosting, or via `server.ts`.
- `server.ts` — Express: serves the app (Vite middleware in dev, `dist/` in production) + allowlisted `/api/proxy` relay.
- `cloudflare-worker/worker.js` — complete self-contained Cloudflare Worker proxy, ready to paste into the dashboard. `ALLOWED_HOSTS` mirrors `server.ts` `ALLOWED_PROXY_HOSTS` — keep both in sync when adding boards.
- `checkfirst-extension/` (v1.3.0) — Chrome MV3 unpacked extension: `manifest.json` (16 content-script URL patterns), `extractor.js` (per-site advert extraction), `content.js` (floating button, `#job=` hash handoff), `popup.html`/`popup.js` (toolbar popup, works on any page via `activeTab`+`scripting`).
- `scripts/smoke.mjs` — 101-check smoke suite (details below).
- `.github/workflows/ci.yml` — node 22, `npm run lint` (tsc) + `npm test` on every push/PR.

## How a live search works

Pipeline, in execution order (all functions in the `index.html` inline script):

1. **Input capture** — role text (or "Any — Match from my CV automatically", resolved via `getActiveSearchBaseRole` from CV-derived suggestions), location, radius, hours.
2. **Query normalization** — `normalizeSearchKeywords` strips punctuation, seniority fluff, brackets and locations into clean 1–3 word keywords; `slugifyForBoard` makes URL-safe slugs.
3. **URL building** — `buildExternalUrl(board, kw, loc, rad, hrs)` has a branch per board (see table below).
4. **Fetch** — `fetchWithFallback` races proxies in three waves:
   - wave 1: user-configured or baked-in Cloudflare Worker (`DEFAULT_PROXY_URL` = `https://checkfirst-proxy.kienandbeau.workers.dev`);
   - wave 2: direct + same-origin `/api/proxy` + allorigins/raw + codetabs + corsproxy.io;
   - wave 3: allorigins/get + cors.lol + `r.jina.ai` (markdown).
   Abort/cancellation is propagated via `AbortController` through every wave.
5. **Parsing** — per-board `parse{Board}Listings` handle three input shapes: server-rendered HTML (DOMParser), markdown relay text (`isMarkdownRelayText` → `parseMarkdownJobListings` with per-board `urlRe`), and raw-anchor regex fallback when DOM parsing yields nothing. Reed additionally extracts `__NEXT_DATA__` JSON. Every parser dedupes by job ID and rejects nav/meta junk via `GENERIC_JOB_META_RE`.
6. **Bot-wall detection** — `isBotBlockHtml` (Cloudflare/CSJ "Quick check", Akamai 403s) and `isServiceDownHtml` produce explicit blocked/down cards instead of fake "0 results".
7. **Role-fit filtering** — `filterListingsByRoleFit(listings, kw, limit=12)`: tokens from `normalizeSearchKeywords`, title hit = +3, description hit = +1; keeps title hits (score ≥ 3), else description hits (≥ 2). **Never-blank rule:** fetchers using a location fallback (CharityJob attempt 2, CV-Library attempt 3) return the unfiltered location results (capped at 12) when the filter matches nothing.
8. **Aggregation** — `runLiveSearch` dedupes across boards by URL or title+company, applies `#liveJobsSort` (match/distance/pay) in `renderLiveResults`, then `interleaveBySource` round-robins per-source queues so no long same-site runs appear (interleave happens after sort, preserving it).
9. **Evaluation & render** — `evaluateListingForCard` runs the advert checks per listing; `renderJobCardHtml` renders cards using `buildCardSnippet` (strips title/company echo + bounded meta-head regex for Location/Salary/£-rate/contract/"posted ago" lines, sentence-boundary cut 60–160 chars, else word cut at 150 + ellipsis; CSS line-clamps to 3 lines). `applyThreeRowScroll` measures the 4th card row and caps each `.live-list.scroll-3rows` at exactly 3 visible rows with a scrollbar.
10. **Standard first, upgrades below** — `stdItems` render above `upItems` (Career Upgrade matches from `matchListingCareerUpgrade`); results panel has sub-tabs `#paneResults` (Verdict & Fit) / `#paneDocs` (Documents & Interview Prep) via `switchResultsTab`.

## Board status (verified live December 2026)

| Board | Endpoint strategy | Status |
|---|---|---|
| NHS Jobs | `jobs.nhs.uk/api/v1/search_xml` (official XML) | ✅ most reliable |
| Reed | slug `reed.co.uk/jobs/{kw}-jobs-in-{loc}` + query fallbacks | ✅ |
| DWP | Work Hub `jobs.service.gov.uk/jobs/search?keywords=&location=` (distance params ignored) | ✅ |
| CV-Library | 3 attempts: query `?q=&location=&distance=` → slug `/{kw}-jobs-in-{loc}` → location-only `?location=` (filtered) | ✅ |
| Totaljobs | slug `totaljobs.com/jobs/{kw}/in-{loc}`; postcode → query `?Keywords=&Location=&Radius=` | ✅ |
| CharityJob | `charityjob.co.uk/jobs?Keywords=&Locations=`; fallback `?Locations=` only (accepts postcodes; filtered) | ✅ |
| Civil Service Jobs | `civilservicejobs.service.gov.uk/csr/jobs.cgi?...` — "Quick check needed" JS/cookie wall blocks every datacenter/relay IP; no keyless API exists | 🔗 link + extension only |
| Jobsite | Akamai 403s all relays | 🔗 link + extension only |
| Indeed / LinkedIn | blocks automated fetching | 🔗 link + extension only |

Link-only boards share one branch in `searchBoard`: open a pre-filtered search URL + show extension-grabber instructions (no red error badges, no wasted fetch time). Their dormant fetchers/parsers (`fetchCsjJobs`, `fetchJobsiteJobs`) remain in code and smoke-tested in case a route reopens. `sourcesToRun 'all'` = 6 live sources: `['nhs','reed','dwp','cvlib','totaljobs','charityjob']`.

**Adding a board checklist:** `buildExternalUrl` branch → parser (+ markdown + anchor fallbacks) → fetcher (with never-blank fallback if location-based) → button in `#liveJobsCard` → `searchBoard` wiring → `sourcesToRun 'all'` → `server.ts` allowlist → `cloudflare-worker/worker.js` `ALLOWED_HOSTS` → redeploy worker → extension manifest/extractor if grabbing details → smoke tests.

## Advert checking & zero fabrication

- `analyzeDeterministic(advert, cv, constraints)` produces findings `{ level: 'red'|'amber'|'green', kind, label, quote }`; `findQuote` supplies the exact advert quote; `getStatusEmoji` maps `kind: 'scam'` → ⛔ (red blocks the card).
- Covers: driving/rural/CSCS/SIA/DBS (negation-guarded), pay maths (hourly/weekly/daily/annual, pro-rata, umbrella/CIS), shift-window clashes, UK distance + transit (postcodes.io geocode + haversine), closing dates, scam patterns (fees, passport/bank requests, WhatsApp/Telegram, commission-only, unpaid trials, gift-card/crypto, cash-in-hand, wage deductions, MLM claims, high-pay-no-experience).
- Documents: `buildDeterministicDrafts` writes CV/cover letter/supporting statement/interview prep from CV structure only; `findFabricatedDetails` + `auditZeroFabrication` block any draft inventing employers/dates/qualifications; Gemini polish (optional, user key) is bounded by the same audit.
- Results docs render via `formatSingleDocumentHtml` + `sanitizeDocText`; pre-styling prose templates are the canonical version (a later styling pass broke sentence structure once — reverted; don't re-touch prose templates for cosmetic reasons).

## Extension

- Content script injects on 16 URL patterns (Reed, Indeed, NHS ×2 hosts, DWP Work Hub + Find a Job, CV-Library, Totaljobs, CWJobs, Monster, DWP Work Hub alternative, Civil Service Jobs, Jobsite, CharityJob, LinkedIn).
- `extractor.js` has a per-site branch; `pickDescription` grabs the real advert body (≥250-char check) and never portal `<h1>`/title chrome.
- Handoff to the app is a `#job=` URL hash (`checkIncomingHashJob`). Toolbar popup works on any site.
- Keep `GENERIC_JOB_META_RE` in sync across `index.html`, `content.js`, `popup.js`.

## Testing

`npm test` runs `scripts/smoke.mjs` (101 checks):
- extracts the inline `<script>` from `index.html` and `node --check`s it;
- builds sandbox segments by slicing between marker functions — `QUERY_FLUFF_RE → DEFAULT_PROXY_URL` (URL builders/normalizers) and `isMarkdownRelayText → evaluateListingForCard` (parsers/fetchers/helpers); function declarations become sandbox props, `const`/`let` must be read via `sandbox.X`;
- stubs `document`/`DOMParser`/`fetchWithFallback` (call-log stubs assert multi-attempt fallback chains);
- covers every board's URL builder, bot-wall patterns, parser fallbacks (HTML + markdown), NHS XML, role-fit filter (incl. never-blank), CharityJob/CV-Lib fallback chains, interleave, and `buildCardSnippet`.

CI (`.github/workflows/ci.yml`) runs lint + tests on every push/PR — nothing ships red.

## Deployment & workflow

- **Workflow: commit directly to `main`** (repo owner downloads the ZIP of `main`; no PR dance unless asked). Old `vibe/*` branches are never deleted.
- Static hosting fetch path relies on the Cloudflare Worker: dashboard → Workers → `checkfirst-proxy` → Edit code → paste `cloudflare-worker/worker.js` → Deploy. Missing-`?url=` preview errors in the editor are correct behavior.
- Release check before reporting to the user: `npm test` + `npm run lint` green → `git status --short` clean/expected → push → `gh run list` CI success → give fresh ZIP link (`https://github.com/kienandbeau-rgb/CheckFirstLatest/archive/refs/heads/main.zip`) and note whether the extension needs reloading.

## Known gaps / low-priority backlog

- Extension `GENERIC_JOB_META_RE` parity is manual (no shared module).
- GitHub Pages hosting decision pending (works via Worker relays either way).
- Reed API key (official API) would be more robust than scraping.
- Mobile/accessibility polish pass (Calm/Large-text toggle exists; no full audit).
- CSJ/Jobsite fetchers are dormant — revisit if their walls lift or a keyless API appears.
- Careers-upgrade tier detection is heuristic (`matchesCareerLadderStep`); mis-tiered listings are possible.

## Maintenance notes

- Never hardcode a Gemini key in the public client; the key field is user-local (`localStorage`).
- DWP = Work Hub (`jobs.service.gov.uk`), not the retired Find-a-Job endpoint; detail URLs are `/jobs/{24-hex}`.
- Advert cleaning (`cleanPastedAdvert`, `repairJobMeta`) has a glued one-line-input branch that re-splits sentences; `repairJobMeta` self-repairs persisted cards on load.
- Saved searches auto-check on load (`autoCheckSavedSearches`) with a snapshot/restore around the inputs (`getSearchInputSnapshot`/`setSearchInputs`).
- Tracker CSV export is BOM + CRLF so Excel opens it cleanly; chase badge fires at 7+ days on "Applied".
- Results panel sub-panes (`#paneResults`/`#paneDocs`) — anything rendering verdicts/kit must target the right pane; print CSS forces both visible and hides the tabs.
