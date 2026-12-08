# CheckFirst — project instructions

Read this before changing anything. It exists so every chat in this project starts from the same facts instead of rediscovering them.

## What this is

A UK job-search app in a single `index.html` (plus a local host, a browser extension and a Cloudflare Worker proxy). It screens job adverts against UK pay and credential rules, checks a CV against UK standards, and drafts application documents that cannot invent anything.

## Run and check

```
npm install
PORT=3000 npm start          # http://127.0.0.1:3000/  (#demo loads a worked example)
npm test                     # smoke + document-quality suites (699 checks)
npm run lint                 # tsc --noEmit
npm run build:extension      # packages the extension for Chrome/Edge/Brave and Firefox into dist-extension/
```

Always keep `npm run lint` and `npm test` green. Both are what CI runs.

## Hard rules

1. **Zero fabrication.** Never invent a skill, licence, qualification, employer or date — in the product, in documents it generates, or in sample data. The guardrails (`auditZeroFabrication`, `findFabricatedDetails`) are the point of the app.
2. **No personal data in this repository.** No real names, postcodes, phone numbers, emails, personal hostnames or CV files. Sample data is fictional (`Alex Taylor`, Ofcom-reserved `07700 900123`, `example.com`). `.cloud-attachments/` holds private uploads and stays gitignored.
3. **Keep it one app.** Do not split `index.html` into a framework build. Server capabilities layer on top; they do not replace the single-page core.
4. **Nothing is claimed about a person that their CV does not evidence.** Phrase gaps as "not shown in your CV", never "you lack it".
5. **Commits and pushes only when asked.** No deploys, publishes or reviews without an explicit request.

## Where things are

| Path | What |
|---|---|
| `index.html` | The whole app: search, screening, CV coach, document studio, tracker |
| `docs/HANDOVER_CHECKFIRST.md` | Engineering log: what was built and why, in order |
| `docs/BUSINESS_CHECKFIRST.md` | Business notes and the honest constraints |
| `docs/PILOT_CHECKFIRST.md` | External 8-week provider pilot offer (send-ready) |
| `docs/PLAYBOOK_CHECKFIRST.md` | Internal one-person operating plan |
| `docs/MARKET_CHECKFIRST.md` | Competitor research, the UK problems none of them solve, and how each is addressed |
| `scripts/smoke.mjs` | Board parsers, geocoding, document generation, advert screening |
| `scripts/docquality.mjs` | Writing rules, zero-fabrication audits, CV coach, pivot, outreach |
| `scripts/cvformats.mjs` | CV format regression suite: em-dash bullets, emoji headings, pipe tables, two-column pastes, MM/YYYY dates, flattened pastes |
| `checkfirst-extension/` | MV3 extension (indeed/LinkedIn/Civil Service/Work Hub capture) |
| `cloudflare-worker/worker.js` | CORS proxy mirror of the server allowlist |
| `server.ts` | Express host and `/api/proxy` |

## Quirks worth knowing

- The test suites load the inline script by slicing `index.html` between `const STORAGE_KEY` and `function getActiveKitKind`, so new functions must sit inside that range to be testable.
- `pasteAndCheck()` reads the **clipboard**, not the textarea. Uploaded adverts go through `addUploadedJob` + `selectUploadedJob`.
- Everything is local-first: `localStorage` only, no accounts, no analytics. The optional Gemini features need a user-supplied key and are off by default.
- Previewing needs `PORT=3000 npm start`; the shell default `PORT` here is 0.

## Versions

- `v2.1` — unreleased (working tree): honest credential matching, UK advert findings, pin-and-compare, closing dates, save-from-search, CV format normalisation, Chrome + Firefox extension builds.
- `v2.0` — current tag: pivot gaps, advert-gap note, `#demo`, fictional sample data, pilot pack.
- `v1.0` — archived baseline before that work.
