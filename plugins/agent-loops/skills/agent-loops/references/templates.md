# Templates

Adapt the wording to the repo's conventions if it has its own (check `.github/`, `CLAUDE.md`, `CONTRIBUTING.md`).

## Ticket
Title: `<Area>: <outcome in plain words>` (for example, `Checkout: agents can request a quote`)

```markdown
**Owner:** Agent (<agent>), with review by <human>
**Depends on:** #<n>, or none
**Touches:** <path>, <path>
**Design:** needed | none

## Context
Why this matters, and links to related tickets and docs.

## Goal
One or two sentences: what's true when this is done.

## In scope
- …

## Out of scope
- …

## Inputs required from <human>
- [ ] <fact, credential, decision or copy the agent must not invent>, or "None"

> **Agent:** if any input above is missing, comment listing exactly what's needed, move to Blocked, and stop. Don't guess.

## Acceptance criteria
- [ ] Observable behaviour, testable as written

## Definition of done
- [ ] Tests (acceptance and unit) pass in CI
- [ ] Reviewed and QA'd; PR lists changes, risks and where to look first
```

`Design: needed` when the ticket changes anything a person sees or reads in the product (a page, a component, an email, CLI output); `none` for work with no visible change. The Principal Designer runs only on `needed`. A ticket without the line is the designer's to judge.

## Design spec
Posted by the Principal Designer as one comment on the ticket, before any code. The heading is matched by the runner, so keep it exactly. Leave out a section that does not apply; never fill one with guesses.

```markdown
## Design spec
For <ticket title>. Frames: <link to the design file>, or none (this spec is the source of truth).

### Flow
1. Where the person starts, each step, and where they end up. One line per step.

### States
| State | What the person sees |
| --- | --- |
| Empty | … |
| Loading | … |
| Error | … (what went wrong, and what they can do) |
| Success | … |
| Long or unusual content | … (long names, many items, no image) |

### Layout (mobile first)
- **320 px:** …
- **768 px:** what changes
- **1024 px and 1440 px:** what changes

### Reuse
- Components: `<existing component>` for …; new: `<name>`, because nothing existing fits.
- Tokens: spacing, colour and type from <where they live>. No new values, or the new ones and why.

### Accessibility
- Keyboard order and what receives focus after each action; visible focus.
- Accessible name for each control; how errors and async results are announced.
- Contrast for any new colour pair; touch targets at least 44 by 44 px; reduced motion.

### Copy
- Labels and messages, written out. `<placeholder: what is needed>` for any fact, price, claim, or brand or legal line the human must supply (also listed under Inputs required).

### Design acceptance criteria
- [ ] Observable on the running change, with the state and the width: "At 320 px the table scrolls inside its card and the page does not scroll sideways."
```

## Blocked comment
```markdown
Blocked: this needs input before work can continue.
- [ ] <exactly what's needed, and why>
Once provided, move the card back to Backlog (or comment) and the loop will pick it up.
```

## Duplicate / conflict note (Staff TPM sweep)
```markdown
Board sweep for <new work>: this overlaps with #<n> (<how>). Proposal: <merge into #n | split scope | sequence after #n>. Decision needed from <human>: <question>, or none.
```

## Branch and commits
- Branch: `<ticket>-<short-slug>`, for example `issue-42-agent-quotes` or `PROJ-123-agent-quotes`
- Commits: Conventional Commits, `type(scope): summary` (`feat`, `fix`, `docs`, `test`, `refactor`, `ci`, `chore`), with the body explaining why

## Pull request
Title: the repo's own title convention if it documents one; otherwise Conventional Commits style, about the outcome: `feat(checkout): agents can request a quote`. The ticket's `<Area>: <outcome>` title is for the board: don't carry it into the PR title.

```markdown
## Summary
What changed and why, in two or three sentences.

## Key changes
- `path/file`: what and why

## Risks
What could break, migrations, flags, follow-ups.

## Where to review first
The one or two places that matter most.

## Verification
Commands run and results; screenshots for UI.

Closes <ticket>
```
Assign the responsible person, add labels from the repo's existing set, and add the PR to the project.

## Security review
Posted by the Principal Security Engineer as one comment on the PR. Not used on the quick exit: a change with no security impact gets a one-line comment. Findings also go inline, on the line they concern. Never include a secret's value, real personal data, or a working exploit for a hole that is live in production.

```markdown
## Security review: <PR title>
Reviewed <commit> on <date>. Views: white-box (diff), grey-box and black-box on <preview URL | local build | not run: why>.

**Threat model**
- Data: <what, whose, how sensitive>
- Entry points: <new or changed>
- Trust boundaries: <crossed>
- Attackers: <who>
- Worst case: <the one that matters most>

| # | Severity | Finding | Attack path (who, how, what they get) | Status |
| --- | --- | --- | --- | --- |
| 1 | Critical / High / Medium / Low | … | … | Fixed in <sha> / Open / Ticket #… |

**Defences checked:** logging · limits · least privilege · reversible · fails closed (only those that apply, each with what was found)
**Not looked at:** <what was out of reach or out of scope>, or nothing
Verdict: **Cleared**, **No security impact**, **Back to engineering** (which findings), or **Blocked** (what a human must do).
```

## QA report
```markdown
## QA report: <PR title>
Tested <preview URL / build / version> on <date> with <Claude in Chrome | Playwright | CLI | curl>.

| Acceptance criterion | Result | Evidence |
| --- | --- | --- |
| … | ✅ / ❌ | screenshot, command output, or link |

**Design acceptance criteria:** <n> of <n> met, at <widths> (only when the ticket has a Design spec)
**Edge cases:** inputs ✅ · navigation ✅ · network ✅ · no-JS ✅ · a11y ✅ · mobile ✅ · CLI exit codes ✅ (only those that apply)
**Found and fixed:** … (or none) · **New tickets:** #… (or none)
Verdict: **Ready to merge**, or **Back to engineering** (why).
```
