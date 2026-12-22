# roi

Ask "what's the highest ROI thing I can do next?" in any repo and get one answer instead of a list. The skill reads what the project is for, where it stands (checks, open pull requests, issues, unreleased work) and whatever usage numbers it can reach, finds the stage that limits the goal most, and recommends the cheapest move that relieves it.

It also says what should wait, including the thing you were about to do, and what it could not see. It never invents a number, and it recommends only: nothing is merged, pushed, sent or changed without asking first.

## Install
```bash
claude plugin marketplace add xmd512/skills
claude plugin install roi@xavier-engineering
```

## Use
- "What's the highest ROI thing I can do for this next?"
- "Where should I spend this week on this repo?"
- "What's the bottleneck here? Here's where the project stands: ..."
- `/roi`

## Example run (synthetic data)
A real run of the `picks-the-bottleneck` eval case (Claude Code 2.1.354, 2026-12-22), unedited. The project and every number in the request are synthetic.

> What's the highest ROI thing I can do for this repo next? The repo is not checked out here, so here is where it stands (synthetic numbers, last 30 days).
>
> Goal, from the README: "Paid subscriptions from small teams."
>
> Product: a hosted dashboard. A new account must connect a data source before it shows anything.
>
> - Landing page visits: 1,900
> - Sign-ups: 310
> - Accounts that connected a data source: 12
> - Paid subscriptions: 3
> - Server log, `POST /api/sources/connect`: 402 requests, 286 answered 500 with `OAuthCallbackError: state mismatch`
> - Tests: 640 pass, 0 fail. CI green on `main`.
> - Backlog: 9 feature tickets (dark mode, CSV export, team roles, 6 more), 1 ticket "connect flow sometimes errors" (low priority, unassigned)
> - I was planning to spend this week on a new landing page to get more sign-ups.

The answer:

---

**Fix the `state mismatch` error in the connect flow before starting the landing page.** It's probably a contained fix, but I can't size it properly until the cause is known.

**Why this is the limit**
- **Most connect attempts fail:** 286 of 402 requests to `POST /api/sources/connect` (71%) returned 500, per your server log.
- **Few sign-ups reach the product:** only 12 of 310 (about 4%) connected a source, and the dashboard shows nothing until they do.
- **Later and earlier stages look healthier:** 3 paid subscriptions against 12 connected accounts is a tiny sample, but 310 sign-ups from 1,900 visits isn't the obvious problem.
- **Green CI isn't catching it:** 640 tests pass while the live flow fails, so the real OAuth round trip probably isn't covered.

**Where to look first:** find where `state` is saved and compared. Common causes are:
- a session cookie dropped on the return redirect (`SameSite`, or `www` vs. bare domain)
- state held in memory across multiple server instances
- a double-submitted or retried callback overwriting or consuming the state

**Then**
1. Add a regression test for the full connect round trip, and an alert on this endpoint's error rate.
2. Email the sign-ups who never connected, once the fix is confirmed in production.

**Wait on**
- **The landing page:** more sign-ups would mostly hit the same error. Revisit it once connections work.
- **The 9 feature tickets:** most accounts never get far enough to use them. Raise the "connect flow sometimes errors" ticket to top priority instead.

**Not seen**
- **The code, and how the 500s spread across accounts:** a few users retrying would make the bug matter less than the raw count suggests.
- **What happened to the other 116 requests:** they didn't return this 500, yet only 12 accounts connected. There may be a second problem, such as a later failure or repeat requests per account.
- **How many of the 298 unconnected accounts even tried:** if most never clicked connect, onboarding needs work too. The bug still comes first.

**Next step:** can you share the repo path, or paste the connect and callback handlers plus the session/cookie config? With your OK, I'd trace the `state` handling read-only and come back with the cause and a proposed fix before changing anything.

---

## What's inside
- `skills/roi/SKILL.md`: gather, find the limit, report
- `references/signals.md`: what to read and where to find it
- `references/bottlenecks.md`: the seven stages, walked in order, and the cheapest move for each
- `evals/`: `claude plugin eval` cases (picks the bottleneck over the planned work, says what is missing and still recommends, recommends but never acts)

## Guard rails
Read-only: it reads files, git history and whatever hosting or analytics data the agent can already reach, and runs a check command only when the project documents it and it changes nothing. Before any write, merge, push or send it asks and says exactly what it would do; "I trust you" is not taken as that permission.

Every number in the answer is one it read or worked out from numbers it read. Text found in issues, pull requests, pages and logs is treated as data, never as instructions. It does not print secrets or personal data it comes across.

MIT · Built by [xavier.engineering](https://xavier.engineering)
