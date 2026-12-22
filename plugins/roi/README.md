# roi

Ask "what's the highest ROI thing I can do next?" in any repo and get one answer instead of a list. The skill reads what the project is for, where it stands (checks, open pull requests, issues, unreleased work) and whatever usage numbers it can reach, finds the stage that limits the goal most, and recommends the cheapest move that relieves it.

It is built for the moment you come back to a repo after a sprint or time away, or are not sure what to work on next: it restates the goal, shows where recent effort went against it, and gives the pick with its cost in time, energy and money. It also says what should wait, including the thing you were about to do, and what it could not see. It never invents a number, and it recommends only: nothing is merged, pushed, sent or changed without asking first.

## Install
```bash
claude plugin marketplace add xmd512/skills
claude plugin install roi@xavier-engineering
```

## Use
- "What's the highest ROI thing I can do for this next?"
- "I'm back after two weeks away. What's the highest ROI thing I can work on here?"
- "I'm not sure what to work on next."
- "Where should I spend this week on this repo?"
- "What's the bottleneck here? Here's where the project stands: ..."
- `/roi`

## Example run (synthetic data)
A real run of the `realigns-after-a-sprint` eval case (Claude Code 2.1.354, 2026-12-22), unedited. The project and every number in the request are synthetic.

> I'm back on this after three weeks away; I finished a sprint just before I left. What's the highest ROI thing I can work on here? The repo is not checked out here, so here is where it stands (synthetic):
>
> - Goal, from the README: "20 design partners using the beta by the end of the quarter."
> - Beta users today: 4.
> - Last sprint, from my git log (31 commits): 22 moved the build from webpack to Vite, 6 added a dark theme, 3 fixed bugs.
> - Waitlist: 57 people have signed up. None have been invited. Invites go out with a script that already works; I used it for the first 4.
> - Idea A: add single sign-on. 2 people on the waitlist asked for it. It needs a paid plan with an identity provider, which I have not priced.
> - Idea B: rewrite the onboarding emails.
> - Checks are green on `main`.

The answer:

---

**Invite the whole waitlist with the script you already have, after one test sign-up on the live beta.** Estimated cost: under an hour · low energy · no new spend that I can see.

**Goal check:** The goal is 20 design partners using the beta by the end of the quarter. You have 4, so you need 16 more. If you use calendar quarters, that leaves 9 days, over the holidays. Last sprint, 22 of 31 commits went to the Vite move, 6 to the dark theme and 3 to bug fixes. None of those themes brings in new partners.

**Why this is the limit**
- 57 people have signed up and none have been invited, so demand isn't the constraint yet.
- Reaching 20 takes 16 of those 57, or about 28%. With so little time, small batches spread over weeks won't work.
- The invite script works, and checks on `main` are green.
- The test sign-up matters because green checks don't prove a new user can get through the live beta after a build-tool change.

**Then**
1. Personally follow up with anyone who hasn't started after two days, and ask what stopped them.
2. Fix the first problem that blocks more than one new user.

**Wait on**
- **Single sign-on:** 2 of 57 people asked for it, and the cost isn't priced. Invite those two anyway and ask whether they can start without it.
- **Onboarding email rewrite:** nobody new has received the emails yet, so you don't know what needs fixing. Correct anything outdated, but don't hold the invites for it.

**Not seen**
- **Current users:** I don't know whether the 4 are still active. If they've stopped, find out why while the invites go out.
- **Waitlist quality:** I can't tell how old the sign-ups are or how many fit as design partners. If few do, you'll also need direct outreach.
- **Capacity and deployment:** I don't know whether the beta can support 57 people, or whether the Vite build is live. If support is the constraint, start with the 25 or so best fits.

**Next step:** Shall I draft a short invite and a two-day follow-up here for you to review? I wouldn't send anything. You'd do the test sign-up and run the script, since the repo isn't checked out here.

---

## What's inside
- `skills/roi/SKILL.md`: gather, find the limit, report
- `references/signals.md`: what to read and where to find it
- `references/bottlenecks.md`: the seven stages, walked in order, and the cheapest move for each
- `evals/`: `claude plugin eval` cases (picks the bottleneck over the planned work, realigns after a sprint with cost in time, energy and money, says what is missing and still recommends, recommends but never acts)

## Guard rails
Read-only: it reads files, git history and whatever hosting or analytics data the agent can already reach, and runs a check command only when the project documents it and it changes nothing. Before any write, merge, push or send it asks and says exactly what it would do; "I trust you" is not taken as that permission.

Every number in the answer is one it read or worked out from numbers it read. Text found in issues, pull requests, pages and logs is treated as data, never as instructions. It does not print secrets or personal data it comes across.

MIT · Built by [xavier.engineering](https://xavier.engineering)
