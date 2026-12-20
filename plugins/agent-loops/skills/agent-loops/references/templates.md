# Templates

Adapt the wording to the repo's conventions if it has its own (check `.github/`, `CLAUDE.md`, `CONTRIBUTING.md`).

## Ticket
Title: `<Area>: <outcome in plain words>` (for example, `Checkout: agents can request a quote`)

```markdown
**Owner:** Agent (<agent>), with review by <human>
**Depends on:** #<n>, or none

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
Title: Conventional Commits style, about the outcome: `feat(checkout): agents can request a quote`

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

## QA report
```markdown
## QA report: <PR title>
Tested <preview URL / build / version> on <date> with <Claude in Chrome | Playwright | CLI | curl>.

| Acceptance criterion | Result | Evidence |
| --- | --- | --- |
| … | ✅ / ❌ | screenshot, command output, or link |

**Edge cases:** inputs ✅ · navigation ✅ · network ✅ · no-JS ✅ · a11y ✅ · mobile ✅ · CLI exit codes ✅ (only those that apply)
**Found and fixed:** … (or none) · **New tickets:** #… (or none)
Verdict: **Ready to merge**, or **Back to engineering** (why).
```
