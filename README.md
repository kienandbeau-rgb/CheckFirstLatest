# CheckFirst — UK Job Finder & Honest CV Tailor

A £0-budget UK job finder, advert dealbreaker/scam checker, and zero-fabrication CV, supporting statement, cover letter, and interview prep builder. All user data (CV, extras, tracker, saved searches) stays in the browser's `localStorage` — nothing is uploaded.

## What's in the repo

| Path | What it is |
|---|---|
| `index.html` | The entire web app — one standalone file with a single inline `<script>` (~7,500 lines) |
| `server.ts` | Express server: serves the app (Vite dev middleware or `dist/`) and provides the allowlisted `/api/proxy` relay with manual per-hop redirect checks |
| `cloudflare-worker/worker.js` | Free Cloudflare Worker CORS proxy mirroring `server.ts`'s host allowlist and manual redirect checks |
| `checkfirst-extension/` | Unpacked Chrome MV3 extension — grabs clean adverts from UK job boards and passes them back to CheckFirst via `#job=` / gzipped `#jobz=` URL hashes |
| `scripts/smoke.mjs` | Automated Node smoke suite: syntax-checks the inline script and tests query normalization, URL builders, bot-wall detection, board parsers, role-fit filtering, interleaving, advert structuring, proxy allowlist parity, and extension sync |
| `scripts/docquality.mjs` | Document-quality suite: runs the real CV/statement/letter generator against warehouse, care and office fixtures and asserts the writing rules (no duplicated or run-on sentences, duty grammar, credentials never overstated, honest gap lines, length budgets, document typography CSS) |
| `.github/workflows/ci.yml` | CI: `npm run lint` + `npm test` on every push/PR |
| `docs/` | `HANDOVER_CHECKFIRST.md` (engineering session log) and `BUSINESS_CHECKFIRST.md` (business notes) |

## Running it

```bash
npm install
npm start        # serves the app + /api/proxy on http://localhost:3000
npm run dev      # same, with Vite dev middleware
npm test         # smoke + document-quality suites
npm run lint     # tsc --noEmit
npm run build    # vite build -> dist/
```

`npm start` is the recommended way to run: the same-origin `/api/proxy` gives the most reliable live listings. Opening `index.html` directly (or from GitHub Pages) works too — live searches then use the baked-in Cloudflare Worker proxy and public CORS relays as fallbacks.

## Live job-board search

- **Live-fetched boards:** NHS Jobs (official XML API), Reed, DWP Work Hub (`jobs.service.gov.uk`), CV-Library, Totaljobs, and CharityJob.
- **Link + extension boards:** Civil Service Jobs, Jobsite, Indeed UK, and LinkedIn Jobs (open pre-filtered searches and pull adverts back in 1 click with `checkfirst-extension/`).
- Search terms are normalized to clean 1–3 word keywords; fetches race `/api/proxy`, `DEFAULT_PROXY_URL` (`cloudflare-worker/worker.js`), and public relays including `r.jina.ai` markdown fallback; parsers include raw-HTML fallbacks and non-destructive card overflow toggles for long DWP adverts.

## Privacy

Zero-friction, local-first: CV text, constraints, tracker, saved searches, and recent checks stay in the browser (`localStorage`, with current live search results cached temporarily in `sessionStorage`). The only optional external service is a user-supplied client-side Gemini API key (Settings) for screenshot OCR and AI prose polish. Both `server.ts` and `cloudflare-worker/worker.js` restrict proxied fetches to explicitly allowlisted UK job-board and geocoding hosts.
