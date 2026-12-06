# CheckFirst — UK Job Finder & Honest CV Tailor

A £0-budget UK job finder, advert dealbreaker/scam checker, and zero-fabrication CV, supporting statement, cover letter, and interview prep builder. All user data (CV, extras, tracker, saved searches) stays in the browser's `localStorage` — nothing is uploaded.

## What's in the repo

| Path | What it is |
|---|---|
| `index.html` | The entire app — one standalone file with a single inline `<script>` (~4,700 lines) |
| `server.ts` | Express server: serves the app (Vite dev middleware or `dist/`) and provides the allowlisted `/api/proxy` relay for job-board fetches |
| `checkfirst-extension/` | Unpacked Chrome MV3 extension — grabs an advert from Reed/Indeed/NHS/DWP and pulls it back into CheckFirst via a `#job=` hash |
| `scripts/smoke.mjs` | 101-check smoke suite: syntax-checks the inline script and unit-tests query normalization, board URL builders, bot-wall detection, parser fallbacks for all boards, role-fit filtering, source interleaving, and the card snippet builder |
| `.github/workflows/ci.yml` | CI: `npm run lint` + `npm test` on every push/PR |
| `docs/` | `HANDOVER_CHECKFIRST.md` (engineering session log) and `BUSINESS_CHECKFIRST.md` (business notes) |

## Running it

```bash
npm install
npm start        # serves the app + /api/proxy on http://localhost:3000
npm run dev      # same, with Vite dev middleware
npm test         # smoke suite
npm run lint     # tsc --noEmit
npm run build    # vite build -> dist/
```

`npm start` is the recommended way to run: the same-origin `/api/proxy` gives the most reliable live listings. Opening `index.html` directly (or from GitHub Pages) works too — live searches then use the baked-in Cloudflare Worker proxy and public CORS relays as fallbacks.

## Live job-board search

Searches Reed, NHS Jobs (official XML API), DWP Find a Job, CV-Library, and Indeed UK (via pre-filtered link + extension). Search terms are normalized to clean 1–3 word keywords; fetches race the built-in proxy, the baked-in Cloudflare Worker (`DEFAULT_PROXY_URL`), and public CORS relays; parsers have raw-HTML fallbacks when board markup changes.

## Privacy

Zero-friction, local-first: CV text, constraints, tracker and recent checks stay in the browser. The only optional external service is a user-supplied Gemini API key (Settings) for screenshot OCR and AI prose polish. The Cloudflare Worker proxy only relays fetches to UK job-board hosts.
