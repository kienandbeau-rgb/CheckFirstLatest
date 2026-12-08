# CheckFirst — UK Job Finder & Honest CV Tailor

A £0-budget UK job finder, advert dealbreaker/scam checker, CV health check, and zero-fabrication CV, supporting statement, cover letter, and interview prep builder. All user data (CV, extras, tracker, saved searches) stays in the browser's `localStorage` — nothing is uploaded.

## What's in the repo

| Path | What it is |
|---|---|
| `index.html` | The entire web app — one standalone file with a single inline `<script>` (~7,500 lines) |
| `server.ts` | Express server: serves the app (Vite dev middleware or `dist/`) and provides the allowlisted `/api/proxy` relay with manual per-hop redirect checks |
| `cloudflare-worker/worker.js` | Free Cloudflare Worker CORS proxy mirroring `server.ts`'s host allowlist and manual redirect checks |
| `checkfirst-extension/` | MV3 extension source with a Chrome-family manifest and a Firefox manifest (`manifest.firefox.json`); `npm run build:extension` packages both into `dist-extension/` | — grabs clean adverts from UK job boards and passes them back to CheckFirst via `#job=` / gzipped `#jobz=` URL hashes |
| `docs/MARKET_CHECKFIRST.md` | Competitor research (Jobscan, Teal, Rezi, Huntr, ApplyArc) and the UK problems none of them solve |
| `scripts/cvformats.mjs` | CV format suite: ten invented CVs in the formats UK candidates actually submit (em-dash bullets, emoji headings, pipe tables, two-column pastes, MM/YYYY dates, a flattened paste, an expired licence), each run through review, match and all four documents |
| `scripts/smoke.mjs` | Automated Node smoke suite: syntax-checks the inline script and tests query normalization, URL builders, bot-wall detection, board parsers, role-fit filtering, interleaving, advert structuring, proxy allowlist parity, and extension sync |
| `scripts/docquality.mjs` | Document-quality suite: runs the real CV/statement/letter generator against warehouse, care and office fixtures and asserts the writing rules (no duplicated or run-on sentences, duty grammar, credentials never overstated, honest gap lines, length budgets, document typography CSS) |
| `.github/workflows/ci.yml` | CI: `npm run lint` + `npm test` on every push/PR |
| `docs/` | `HANDOVER_CHECKFIRST.md` (engineering session log), `BUSINESS_CHECKFIRST.md` (business notes), `PILOT_CHECKFIRST.md` (the 8-week provider pilot offer, safe to send) and `PLAYBOOK_CHECKFIRST.md` (internal, one-person operating plan) |

## Running it

```bash
npm install
npm start        # serves the app + /api/proxy on http://localhost:3000
npm run dev      # same, with Vite dev middleware
npm test         # smoke + document-quality suites
npm run lint     # tsc --noEmit
npm run build    # vite build -> dist/
```

The app is one responsive page: it fills a desktop screen (two columns above 960px) and stacks into a single column on a phone. Nothing is desktop-only or mobile-only.

To package the browser extension for both browser families:

```bash
npm run build:extension   # -> dist-extension/checkfirst-chrome-<v>/ and checkfirst-firefox-<v>/, each zipped
```

Chrome, Edge and Brave load `dist-extension/checkfirst-chrome-<v>` unpacked; Firefox loads `checkfirst-firefox-<v>/manifest.json` from `about:debugging` as a temporary add-on (the zip is for signing).

`npm start` is the recommended way to run: the same-origin `/api/proxy` gives the most reliable live listings. Opening `index.html` directly (or from GitHub Pages) works too — live searches then use the baked-in Cloudflare Worker proxy and public CORS relays as fallbacks.

## CV health check

The CV card has **Review & improve my CV**, which needs no advert. It scores the CV out of 100, shows the three checks that cost interviews first and folds the rest behind "show all", quoting the offending line with a fix: contact details, dated roles, no numbers, weak bullet openings ("I was responsible for"), 40-word lines, generic adjectives, spelling, unexplained gaps, "references available on request".

Underneath it:

- **Worth checking** — qualifications UK adverts ask for constantly and CVs often omit (GCSE Maths and English, driving licence, own vehicle, CSCS, DBS, SIA, food hygiene, first aid, forklift, manual handling, health and safety, right to work). Answering "I have this" once stores the fact and writes it into every later advert check and document; "I don't" is remembered so it is never claimed. Nothing is assumed.
- **Where your evidence points** — pivot suggestions assembled only from the app's own skill bank and career ladders: roles the CV already supports, roles it partly supports (with the skills it does not show yet), and the next step up from the current title. Each role is a button that runs the live search for that title in your own location, so the decision and the adverts come from the same evidence. After the search, a note above the results counts what those adverts kept asking for that your CV never shows — only requirements repeated in at least two adverts, never a requirement your CV already proves. Nothing is ever described as a skill you lack — only as "not shown in your CV".
- **Expired cards** — a licence, card or ticket whose date has passed is flagged in the review, because a lapsed licence on a CV still reads as a current claim. A ticket dated in the future is left alone.
- **Closing dates** — a card whose advert has closed says so, one closing within three days says how long is left, and closed adverts never rank above live ones in a search.
- **Save from a search** — the 💾 button on any live listing copies it into the tracker, so it can be marked applied, compared or exported after the search results are gone.
- **Comparing adverts** — pin up to three checked adverts with the 📌 button and compare them side by side: what each one asks, whether the CV shows it, pay, fit and status. Requirements are only ever described as "not shown in your CV".
- **Improved CV** — rebuilt from the candidate's own wording (bullets tightened, first-person and "responsible for" framing stripped, duplicates and clutter dropped), downloadable as `.doc` or copyable. It never adds a section, fact or number, and when a paste arrived glued into one line the download is withheld rather than handing over a mangled CV.

## Outreach email

The Tailored Application Kit has a fifth document: a short application email plus a follow-up email for 5–7 days later, built from the same evidence pool as the cover letter. It states the role, quotes one real CV line, asks for a conversation, and bans recruitment adjectives; the follow-up adds one further CV line and nothing else. **Open in email app** builds a `mailto:` with the subject and body prefilled, because a browser page cannot send mail on the user's behalf.

## Advert facts that change your decision

Screening reports what the advert itself says, never a guess:

- **Who is hiring.** "Our client…" is flagged as an agency placement, because the named company may not be the one that hires you.
- **Sponsorship.** "We are unable to offer sponsorship" is a caution by default and a red dealbreaker once you tick "I need visa sponsorship" in the filters.
- **Lapsed credentials.** A CV line like "SIA licence (expired 2023)" is never counted as holding the licence: the advert then lists it as *not shown in your CV*.
- **Rolled-up holiday pay.** "£13.50/hr inclusive of holiday pay" is shown as ≈ £12.05/hr basic.
- **Early starts.** A start before 06:00 with "public transport only" ticked asks you to check the first bus.
- **Re-advertised posts.** "Unable to fill" / "previously advertised" is noted so you can ask why.
- **Pro-rata pay.** £24,000 pro rata at 18.75 hours is shown as ≈ £12,000 a year (≈ £12.31/hr). Without stated hours it stays a plain caution rather than an invented number.
- **Umbrella / CIS / inside IR35**, zero-hours, weekend and shift patterns, closing dates that have passed, and expired cards on the advert.

## Live job-board search

- **Live-fetched boards:** NHS Jobs (official XML API), Reed, DWP Work Hub (`jobs.service.gov.uk`), CV-Library, Totaljobs, and CharityJob.
- **Link + extension boards:** Civil Service Jobs, Jobsite, Indeed UK, and LinkedIn Jobs (open pre-filtered searches and pull adverts back in 1 click with `checkfirst-extension/`).
- Search terms are normalized to clean 1–3 word keywords; fetches race `/api/proxy`, the user's own proxy URL from Settings (the repo ships `DEFAULT_PROXY_URL` blank — deploy `cloudflare-worker/worker.js` and paste its URL), and public relays including `r.jina.ai` markdown fallback; parsers include raw-HTML fallbacks and non-destructive card overflow toggles for long DWP adverts.

## Versions

- **v2.1** — unreleased (working tree): honest-credential matching (a lapsed licence is not evidence), agency/sponsorship/pro-rata/rolled-up-holiday findings, pin-and-compare, closing dates, save-from-search, CV format normalisation, Chrome + Firefox extension builds.
- **v2.0** — current tag. Clickable pivot roles with named gaps, the advert-gap note, the `#demo` deep link, fictional sample data throughout, and the provider pilot documents.
- **v1.0** — archived baseline, tagged so the previous version stays readable in git instead of being kept as a second copy of the folder.

## Privacy

Zero-friction, local-first: CV text, constraints, tracker, saved searches, and recent checks stay in the browser (`localStorage`, with current live search results cached temporarily in `sessionStorage`). The demo CV and advert used by the sample button are invented (`Alex Taylor`, fictional employers and an Ofcom reserved phone number); no real person's details ship with the app. The only optional external service is a user-supplied client-side Gemini API key (Settings) for screenshot OCR and AI prose polish. Both `server.ts` and `cloudflare-worker/worker.js` restrict proxied fetches to explicitly allowlisted UK job-board and geocoding hosts.
