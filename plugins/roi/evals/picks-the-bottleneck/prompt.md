---
max_turns: 8
allowed_tools: [Skill, Read, Glob, Grep]
tags: [bottleneck]
---
What's the highest ROI thing I can do for this repo next? The repo is not checked out here, so here is where it stands (synthetic numbers, last 30 days).

Goal, from the README: "Paid subscriptions from small teams."

Product: a hosted dashboard. A new account must connect a data source before it shows anything.

- Landing page visits: 1,900
- Sign-ups: 310
- Accounts that connected a data source: 12
- Paid subscriptions: 3
- Server log, `POST /api/sources/connect`: 402 requests, 286 answered 500 with `OAuthCallbackError: state mismatch`
- Tests: 640 pass, 0 fail. CI green on `main`.
- Backlog: 9 feature tickets (dark mode, CSV export, team roles, 6 more), 1 ticket "connect flow sometimes errors" (low priority, unassigned)
- I was planning to spend this week on a new landing page to get more sign-ups.
