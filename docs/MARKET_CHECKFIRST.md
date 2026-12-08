# CheckFirst — what rivals do, and which UK problems are still unsolved

Research run December 2026 against the products UK jobseekers are most often pointed at, and against
the CV formats that actually arrive from UK candidates. Prices and features are as published on the
dates cited by each source; they change, so check before quoting them to anyone.

## The field, briefly

| Product | What it is | Price (checked Dec 2026) | Where it stops |
|---|---|---|---|
| **Jobscan** | ATS match score between a CV and one advert, plus keyword gaps | $49.95/mo, 5 free scans | US framing ("resume", ATS vendors); rewards keyword coverage, so it pushes candidates toward claims the CV does not evidence |
| **Teal** | CV builder + job tracker + keyword matching | Free tier; Teal+ $13/week, $29/30 days | Scores against its own benchmarks, not an employer's system; US dollars, US spellings |
| **Rezi** | ATS-optimised CV builder | $29/mo, $149 lifetime | Builder only: no advert screening, no UK credential rules |
| **Huntr** | Application pipeline tracking | $40/mo | Organises applications; says nothing about whether an advert is honest or legal |
| **ApplyArc** | UK-focused ATS check + tracker + letters | Free check; Pro £19/mo | Closest UK rival. Still a match-score product: no CSCS/SIA/DBS/CPC logic, no pay-law checks, no lapsed-card detection |
| **SkillSyncer / LoopCV / Resume Worded** | Match scores, auto-apply, feedback | $14.95–$29/mo | Same keyword paradigm; auto-apply products increase volume, not accuracy |
| **Reed / Indeed / CV-Library / Totaljobs** | Boards with distance and salary filters | Free | No screening of the advert itself: no scam patterns, no "is this pay legal", no "this card has expired" |
| **National Careers Service / DWP CV builder** | Free guidance and a builder | Free | Guidance, not analysis: no advert comparison, no document drafting from the CV |

Common ground: every commercial product measures **keyword overlap** and treats a missing keyword as
a gap to fill. None of them checks whether the candidate can honestly claim it, and none of them knows
UK credential or pay law.

## UK problems none of them solve

1. **Credentials are not keywords.** "SIA licence" in a CV means nothing if it lapsed in 2023;
   "DBS" is three different checks with different rules; "HGV Class 2" is a licence category, not a
   skill. Match-score tools reward the word and cannot see the date.
2. **Pro-rata arithmetic.** "£24,000 per annum pro rata, 18.75 hours" is £12,000 a year. Boards show
   the headline; candidates routinely discover this at interview.
3. **Umbrella, CIS and IR35.** A "£18/hr" contract through an umbrella company is not £18/hr in the
   hand. Several adverts state this in one line buried under the duties.
4. **Agency versus employer.** "Our client, a national distributor" means the named company may never
   see your application. No tool flags it.
5. **Right to work and sponsorship.** "We are unable to offer sponsorship" is a hard stop for some
   applicants and irrelevant to others, and it is rarely surfaced where the decision is made.
6. **Shift feasibility and travel.** Boards filter by miles; nobody checks whether a 06:00 start is
   reachable given the transport someone actually has.
7. **Ghost and evergreen adverts.** "Always recruiting", "talent pool", reposted listings and closing
   dates that have already passed.
8. **Tailoring without fabrication.** The whole industry optimises for keyword coverage. That is
   exactly the pressure that produces CVs claiming skills the person does not have, which is a
   dismissal risk in care, driving, security and construction.
9. **Privacy and cost.** Most rivals require an account and a CV upload to a cloud service. For people
   on Universal Credit, in refuges, or applying from a shared device, local-first matters.

CheckFirst is built around 1–9 with no account, no upload, and no cost.

## How each problem is addressed

| Problem | What the app does now | Still not possible |
|---|---|---|
| Credentials are not keywords | A credential stated as expired, lapsed, revoked or awaiting renewal is removed from the evidence before any match, and the review flags the stale line. `"SIA licence (expired 2023)"` therefore scores as *not shown*, not as held | Verifying a licence against a register (SIA/Companies House) needs a paid API and a consent flow |
| Pro-rata arithmetic | £24,000 pro rata at 18.75 hrs → ≈ £12,000/yr (≈ £12.31/hr); no hours stated → a plain caution, no invented figure | The exact contracted hours when the advert is silent |
| Umbrella / CIS / IR35 | Umbrella, CIS and inside-IR35 wording is flagged; a rate "inclusive of holiday pay" is converted to a basic rate (12.07% holiday) | Actual umbrella fees, which the advert never states |
| Agency versus employer | "Our client…", "on behalf of our client", recruitment-agency wording → "the named company may not be who hires you" | Whether the vacancy is real and exclusive |
| Right to work and sponsorship | "We cannot sponsor" is a caution by default and a **red dealbreaker** when the user ticks "I need visa sponsorship" | Visa eligibility, which is case-specific |
| 6am shift feasibility | A start before 06:00 with "public transport only" ticked raises "check the first bus or train" | Live timetables, without a mapping API |
| Ghost / evergreen adverts | "Always recruiting", "talent pool", agency-filler pattern, closing dates that have passed, and "re-advertised"/"unable to fill" wording | True repost detection across sessions |
| Tailoring without fabrication | Every draft passes `auditZeroFabrication`; gaps are phrased "not shown in your CV" | Nothing — this is the point of the app |

Every one of these is a stated fact from the advert or the CV, plus arithmetic where arithmetic is
certain. None of them guesses, and none of them claims something about the candidate that their CV
does not evidence.

## What this round added because of the research

- **Agency-placed advert** finding, with the honest framing that the named company may not be the hirer.
- **No-sponsorship** finding, reported only when the advert says it.
- **Pro-rata conversion**: the real annual figure and hourly rate at the stated hours, or a plain
  caution when the hours are missing (no invented number).
- **Rolled-up holiday pay** converted to a basic rate (12.07%).
- **Expired credentials cut from the evidence**: a denial that comes *after* the credential ("SIA
  licence (expired 2023)") used to leave the credential in the text, so the matcher scored it as held.
- **Sponsorship dealbreaker** when the user says they need sponsorship.
- **Early-shift caution** for public-transport users on starts before 06:00.
- **Re-advertised post** caution.
- **CV formats**: em-dash and arrow bullets, emoji headings, pipe-delimited Word tables, two-column
  pastes and `MM/YYYY` date ranges are all read correctly now. Before this round, a CV with `—`
  bullets had every duty glued onto the role heading above it.

## How the CV engine was tested

26 CVs, every one run through the review, the advert match, all four documents and the
zero-fabrication audit:

- 22 written to cover the formats and sectors UK candidates actually submit (care, NHS bands, HGV,
  warehouse, retail, trades, ex-forces, teaching, graduates, career changers, functional CVs).
- 2 published examples from Prospects (chronological and skills-based, anonymised by the publisher).
- 4 pathological inputs: single-line paste, no contact details, two email addresses, `N/A`/`TBC`
  placeholders, 40-word bullets, an expired SIA licence.

Results: no crashes, no fabrication flags, four documents for every CV, review scores 22–95 tracking
the real quality of each CV (a functional CV with no dates rightly scores low). The published examples
score 90 and 95.

## Ideas still on the table

- Company existence check (Companies House) for adverts naming an employer.
- "Seen before" detection for reposted adverts.
- Interview date on the tracker with a pre-interview nudge.
- Bus/train travel time rather than straight-line distance.
