# CheckFirst: one-person playbook

Internal. Not for sending to anyone.

The constraint is not code, it is one person's calendar. Everything below assumes a maximum of **one build day per week** until a pilot is signed. Every other working hour goes to conversations.

## The one thing that decides this

Fifteen real conversations with people who hold learner budgets, inside four weeks. Not emails sent, not connections requested: conversations where you ask *"would you pilot this with 20 learners next term?"* and hear a yes or no.

If nobody says yes, stop selling, keep the app free and public, and treat it as your portfolio and consulting wedge. That is a legitimate outcome, and knowing it by week 6 is worth more than a year of building.

## Weekly rhythm

| Day | Work |
|---|---|
| Monday | Five new outreach emails, personalised. Update the tracker. |
| Tuesday | Calls and demos. Nothing else in the calendar. |
| Wednesday | Build day. Only work that a conversation asked for. |
| Thursday | Follow-ups (the second email is where most replies come from), plus any pilot prep. |
| Friday | 30 minutes: what moved, what stalled, what to drop. |

## Who to contact

Find the person who owns learner outcomes or careers delivery, not the procurement team.

| Buyer | Titles to look for | Where |
|---|---|---|
| FE colleges | Head of Careers, Careers Adviser Lead, Head of Learner Services | College website staff pages; AoC member lists |
| Skills Bootcamp providers | Programme Director, Delivery Manager, Curriculum Lead | GOV.UK Skills Bootcamp provider lists, provider websites |
| Employability charities and Restart supply chain | Operations Manager, Employment Support Manager, CEO (small charities) | Charity Commission register, local CVS directories |
| Housing associations | Employment and Skills Manager, Social Impact Lead | Association websites, G15 and regional members |
| Local authority employment support | Employment Support Officer, Skills Lead | Council website, local growth team |

Start local. A provider within an hour's travel is ten times more likely to say yes, and an in-person session with a real cohort beats any deck.

## Outreach email

Short, specific, one ask. Under 120 words, no attachments.

> Subject: free 8-week pilot for [organisation] learners
>
> Hi [name],
>
> I built CheckFirst, a free UK job-search tool that screens adverts for pay traps and scam risks, checks a CV against real UK standards, and drafts tailored applications that cannot invent a qualification. It runs in the learner's browser: no accounts, no install, nothing to migrate.
>
> I am offering 8-week pilots to a small number of providers, free, for up to 50 learners, including a session with the group and office hours for your advisers.
>
> Would that be useful for [specific cohort] next term? If not, I would value ten minutes on what your advisers actually struggle with.
>
> [name, link, phone]

Personalise the cohort and the pain. If you cannot name their cohort, do not send it yet.

## The 90-second demo

Do this live, in this order, on your own screen:

1. Open the link with `#demo` on the end. It loads a worked example and runs the check itself. Say: nothing installed, no account.
2. Paste one of their real adverts (ask them for a bad one). Show the pay conversion and one red flag.
3. CV health check on a CV-shaped sample: score, top three findings, the ticket prompts.
4. Click a suggested role: live adverts appear, and the note saying what those adverts asked for that the CV does not show.
5. Tailored kit: open the supporting statement, point out that nothing appears that was not in the CV.
6. Tracker and CSV export.

Then stop talking and ask one question: *"Where would this fit in your week, or would it not?"*

## Discovery questions

1. What do your advisers spend the most time on that they resent?
2. How do you currently evidence job-search activity and outcomes?
3. What happens today when a learner brings in an advert that looks wrong?
4. Who decides whether a tool like this gets used, and what would they need to see?
5. What would make an 8-week pilot clearly worth continuing?

## Objections, honestly answered

- **"We already have a case management system."** This is not one, and it does not replace it. It sits on the learner's own device and needs no integration or migration.
- **"No budget this year."** The pilot is free and needs no purchase order. If it proves useful, £500 per term is usually inside a discretionary training budget.
- **"GDPR."** No accounts, nothing uploaded, no tracking. Send the data protection section of `PILOT_CHECKFIRST.md` and offer to complete their questionnaire.
- **"How do we know it works?"** Agree three measures up front: share of the cohort completing a CV check, applications submitted and tracked, and adviser time on CV writing. Review at week 8. Never promise outcomes.
- **"Isn't AI making things up?"** Show the guardrail: drafts are audited against the CV and anything unverified is blocked. That is the whole reason the tool exists.
- **"Who supports it? You?"** One person, two office-hour slots a week, 48-hour email response, no phone support. Say it plainly; it is better than a promise you cannot keep.

## Terms

- Pilot: free, 8 weeks, up to 50 learners, named contact, review date. Always a review date.
- After pilot: £1,500/year up to 150 learners, or £500/term. Floor is £500; below that the support cost is not covered.
- Never take a pilot without a named cohort and a session date. It becomes an unused licence and a bad reference.

## Support boundaries

- Email, 48 hours, weekdays.
- Two 30-minute office-hour slots per week, booked, not drop-in.
- No phone support, no on-site IT troubleshooting, no account administration (there are no accounts).
- Every question asked twice goes into the docs, not into a new feature.

## Do not build until a pilot converts

Auth, Stripe, cloud sync, native `.docx`, extension autofill, a cohort dashboard, employer marketplace, a mobile app, analytics vendor. Each is weeks of your time and none of them answers whether anyone will pay. A cohort dashboard is the first thing to build *after* a signed pilot, and only in the shape that buyer asks for.

## What to measure in the pilot

Manual, honest, and enough for a decision:

| Measure | How |
|---|---|
| Learners who complete a CV check | Count in the session, plus a show of hands at week 4 |
| Adverts checked per learner | Ask at the session; optional export |
| Applications submitted | Learner self-report at week 8 |
| Adviser time saved | Their estimate, in minutes per learner |
| Would you continue, and at what price | Direct question at week 8 |

## If it stalls

- Two follow-ups maximum, then stop. Silence is an answer.
- If three providers in a row say the problem is not real, believe them and change the pitch, not the code.
- If they like it but will not pay, ask what they *do* pay for, and whether this could be part of that.
