# CheckFirst — UK Job Finder & Honest CV Tailor

CheckFirst is a free, privacy-first UK job-hunt tool built around one idea: **never fabricate anything**. You load your real CV, search live UK job boards, and every listing gets checked for dealbreakers, scams and an honest fit score against *your actual experience*. When you're ready to apply, it drafts a tailored CV, cover letter, supporting statement and interview prep sheet — using only what is literally in your CV.

No accounts, no server database, £0 running cost. All your data (CV text, extras, tracker, saved searches) stays in your browser's `localStorage` — nothing is uploaded anywhere.

## What it does

1. **Read your CV** — upload `.pdf`, `.docx`, `.txt`/`.md` (parsed entirely in-browser) or paste text, plus optional extras ("I have a DBS", "I can't drive"…).
2. **Set your constraints** — hours, shift windows, transport, minimum pay, no-CSCS/no-DBS/no-driving, weekends.
3. **Search live job boards** — enter a role (or let it suggest roles from your CV), a UK town/postcode and radius, then search one board or all of them at once.
4. **Every listing is checked automatically** — pay maths (hourly/annual/pro-rata/umbrella), shift clashes, distance and commute, closing dates, DBS/licence requirements, and a scam/exploitation section (upfront fees, commission-only, unpaid trials, WhatsApp-only contact, cash-in-hand…). Each card shows ⛔/⚠️/✅ findings with the exact advert quote, a 🎯 fit % against your CV, and pay/distance badges.
5. **Career Upgrades** — based on your CV history, listings that are a realistic next step up (supervisor, senior, team lead…) are collected in a separate section below the standard results.
6. **Application tracker** — mark jobs Applied/Interview/Offer/Rejected, get 🔔 chase-due badges after 7 days of silence, export everything to CSV.
7. **Tailored Kit** — CV, cover letter, supporting statement and interview prep questions (each paired with your own CV evidence), with copy / `.doc` download / print-to-PDF. A zero-fabrication audit blocks any draft that invents jobs, employers, qualifications or dates. Optional Gemini polish only if you supply your own key.
8. **Chrome extension** — on a job advert in any supported board, click "Check with CheckFirst →" and the advert is pulled straight into the app.

## Job boards

| Board | How it's searched |
|---|---|
| NHS Jobs | Official search XML API — the most reliable source |
| Reed | Web search scrape (`/jobs/{keywords}-jobs-in-{location}`) with embedded-JSON and raw-HTML fallbacks |
| DWP Find a Job | The Work Hub at `jobs.service.gov.uk` |
| CV-Library | Query-string → slug → location-only, three attempts; the location fallback is filtered for role relevance |
| Totaljobs | Slug search (`/jobs/{keywords}/in-{location}`), query fallback for postcodes |
| CharityJob | Role + location search first; if that's empty, location-only search filtered by role (and if nothing matches the role, local jobs are still shown) |
| Indeed UK | Pre-filtered search link + extension grabber (site blocks automated fetching) |
| LinkedIn Jobs | Pre-filtered search link + extension grabber |
| Civil Service Jobs | Pre-filtered search link + extension grabber (a security wall blocks all proxy/datacenter IPs) |
| Jobsite | Pre-filtered search link + extension grabber (firewall 403s all proxies) |

Search terms are normalized to clean 1–3 word keywords before hitting any board. Results are deduplicated across boards, sorted by your chosen sort, then interleaved so you don't get long runs from a single site. If a role search returns nothing, most boards fall back to a location search that's filtered for role relevance — a search never comes back empty when the area has jobs. Card snippets are stripped of board chrome (salary lines, "posted X ago" stamps) and cut at sentence boundaries.

## How fetching works

Opening `index.html` from disk or static hosting (there's no same-origin server), fetches go through a resilience chain:

1. The baked-in Cloudflare Worker proxy (`checkfirst-proxy.kienandbeau.workers.dev`, redeployable from [`cloudflare-worker/worker.js`](cloudflare-worker/worker.js) — allowlist mirrors `server.ts`);
2. direct fetch + same-origin `/api/proxy` (when served by `server.ts`) + public CORS relays;
3. markdown-relay fallbacks (r.jina.ai et al).

Parsers handle server-rendered HTML, embedded `__NEXT_DATA__` JSON, markdown listings and raw `<a>` tags, and detect bot-wall / service-down pages explicitly. `server.ts`'s `/api/proxy` only relays to an allowlist of UK job-board and geocoding hosts, following redirects only within that allowlist.

## Repository layout

| Path | What it is |
|---|---|
| `index.html` | The entire app — one standalone file (~5,100 lines) with a single inline `<script>` |
| `server.ts` | Express server: serves the app (Vite dev middleware, or `dist/` in production) and the allowlisted `/api/proxy` relay |
| `cloudflare-worker/worker.js` | Complete ready-to-paste Cloudflare Worker proxy (for static hosting without `server.ts`) |
| `checkfirst-extension/` | Unpacked Chrome MV3 extension (v1.3.0) — floating "Check with CheckFirst" button on 16 job-site URL patterns, plus a toolbar popup that works on any page |
| `scripts/smoke.mjs` | 101-check smoke suite: syntax-checks the inline script and unit-tests query normalization, URL builders, bot-wall detection, every board's parser fallbacks, role-fit filtering, source interleaving and the snippet builder |
| `.github/workflows/ci.yml` | CI: `npm run lint` + `npm test` on every push and PR |
| `docs/` | [`HANDOVER_CHECKFIRST.md`](docs/HANDOVER_CHECKFIRST.md) (engineering handover) and [`BUSINESS_CHECKFIRST.md`](docs/BUSINESS_CHECKFIRST.md) (commercial plan) |

## Running it

```bash
npm install
npm start        # app + /api/proxy on http://localhost:3000
npm run dev      # same, with Vite dev middleware
npm test         # 101-check smoke suite
npm run lint     # tsc --noEmit
npm run build    # vite build -> dist/
```

`npm start` is the most reliable way to run it (same-origin proxy). The app also works as a single downloaded `index.html` file — it then fetches through the Cloudflare Worker and public relays.

To get the latest version at any time: [download the ZIP of `main`](https://github.com/kienandbeau-rgb/CheckFirstLatest/archive/refs/heads/main.zip) (or just [`index.html`](https://github.com/kienandbeau-rgb/CheckFirstLatest/raw/main/index.html)).

## Privacy

Local-first by design: CV text, constraints, tracker and recent checks never leave the browser except to geocode a postcode (`api.postcodes.io`) and fetch public job listings through the proxies above. The only optional external AI service is a **user-supplied** Gemini API key (Settings), used for screenshot OCR and prose polish — there is no server-side account, database or analytics.

## Development notes

- Work is committed **directly to `main`**; CI runs lint + tests on every push.
- The extension regexes (`GENERIC_JOB_META_RE` and friends) are duplicated in `index.html`, `content.js` and `popup.js` and must be kept in sync.
- See [`docs/HANDOVER_CHECKFIRST.md`](docs/HANDOVER_CHECKFIRST.md) for the full engineering walkthrough: search pipeline, parser architecture, board status, known gaps and maintenance rules.
