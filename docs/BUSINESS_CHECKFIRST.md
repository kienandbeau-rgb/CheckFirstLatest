# CheckFirst — Business & Monetisation Plan

Project: CheckFirst — UK job finder, dealbreaker check & honest CV tailor
Companion to: `HANDOVER_CHECKFIRST.md` (technical state) — this file covers the commercial side.

---

## 1. What the product is (commercial framing)

CheckFirst is the only tool in the UK job-hunt space built around **zero fabrication**: it vets job adverts for scams and dealbreakers, honestly scores fit against the candidate's real CV, and generates tailored application documents that never invent experience. Its differentiator is trust, and every commercial decision below follows from protecting that.

Target users: UK job seekers (especially entry-level, career-change and returning-to-work candidates), and the institutions that support them.

## 2. Revenue models (ranked by attractiveness)

### Model A — Institutional licensing (best margin, primary target)
Nobody pays more reliably for "employability" than organisations graded on outcomes:

| Segment | Why they pay | Indicative price |
|---|---|---|
| University & college careers services | Buy CV/employability tools per student seat | £500–£2,000 / year |
| Apprenticeship & training providers | Funding depends on learner placements | £500–£2,000 / year |
| Councils & charities running employability programmes | DWP-adjacent budgets exist for this | £500–£2,000 / year |

- Product needed: "CheckFirst for Organisations" — current tool plus their branding and a cohort dashboard (optional later).
- Engineering cost: near zero; the honest-document guarantee is a *compliance feature* for them (a tool that invents qualifications is a liability they can't buy).
- Route: free consumer tool → traction and case studies → approach institutions whose learners already use it.

### Model B — Consumer one-off unlock (real but capped)
Job seekers will not subscribe (temporary, cash-tight phase). What works:
- **Free forever**: dealbreaker check, scam detection, fit %, honest match, one tailored document — the "is this advert worth my time" core never gets paywalled.
- **Paid unlock**: **"£9 until you're hired"** one-time payment for unlimited AI-polished documents, multiple CV variants, saved-search alerts, PDF exports, unlimited tracker history.
- Economics: Gemini 2.5 Flash polish costs a fraction of a penny per document; static hosting is ~£0. Even ~100 payers/month ≈ £900/month with near-zero marginal cost.
- Ceiling: realistically £500–£2,000/month at good adoption. Side income, not a business.

### Model C — Recruiter/employer flip (bigger, but a pivot)
The same engine inverted — "screen this candidate honestly against this role" — is a product for SME recruiters and in-house HR. Larger market, different sales motion. Treat as a separate future product, not this tool growing.

### Rejected models
- **Advertising** — instantly destroys the honesty brand.
- **Selling CV data / affiliate CV-writing services** — same reason; the differentiation is "we don't exaggerate for anyone."

## 3. Cost base (very low by design)

| Item | Cost |
|---|---|
| Hosting (GitHub Pages / Cloudflare Pages) | £0 |
| Job data (official APIs: Reed free key, DWP/NHS feeds) | £0 |
| AI polish (Gemini Flash, only when user opts in) | <£0.01 per document |
| Backend for accounts (Cloudflare Workers + free-tier DB) | ~£0 at early scale |
| Payments (Lemon Squeezy / Gumroad handle UK VAT) | ~5% + fee, no setup |
| Domain | ~£10 / year |

## 4. Prerequisites before taking money (in order)

1. **Hosting** — a shareable URL (GitHub Pages works today; the codebase needs no build step). Nobody can pay you through a downloaded file.
2. **Accounts** — "until hired" state and purchases need a login, not localStorage.
3. **Payments** — Lemon Squeezy or Gumroad for the simplest start (they handle VAT), Stripe later.
4. **Privacy page** — plain-English GDPR position: "your CV never leaves your browser unless you enable AI polish"; state where the Gemini call goes.
5. **Terms** — simple terms of use; the tool gives honest drafting help, not regulated advice.

## 5. Growth plan

1. **Host it + publish the extension to the Chrome Web Store** — turns "a project on one laptop" into "a link anyone can open."
2. **Make live search legitimate** — switch to official APIs (Reed key at minimum) and lean on the extension as the primary data source (user's own browser fetches the advert: no server scraping, no ToS problem).
3. **Mobile-first pass** — UK job hunting is phone-heavy; the check → documents flow must work with thumbs.
4. **Saved-search alerts** — the one feature that makes the tool a daily habit; also the natural paid hook.
5. **Community distribution** — r/UKJobs, Facebook job groups, TikTok career creators. The marketing line writes itself: *"It won't let you lie in your own CV."*
6. **Institutional outreach** — once there are real user stories, pitch careers services and training providers (Model A).

## 6. Honest sizing

| Scenario | Realistic outcome |
|---|---|
| Consumer only (Model B) | £500–£2,000 / month at good adoption |
| Consumer + 5–10 institutional licences (Model A) | £3,000–£20,000 / year per licence tier, low support load |
| Recruiter flip (Model C) | Separate product decision, taken later |

## 7. Principles to keep while monetising

- The honest core (check, fit, one document) stays free — it is the trust anchor and the top of the funnel.
- Never charge for anything that would tempt users to overstate their CV.
- Payments buy convenience and capacity (unlimited documents, alerts, sync), never honesty upgrades.
