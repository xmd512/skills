# Run mode

"Run agent-loops on <board URL> for <repo>" means: keep picking the next workable ticket and take it through the phases until nothing is workable or the budget runs out.

## Picking tickets
`scripts/next-ticket.mjs <board.json> [--repo owner/name] [--parallel N] [--exclude 12,14] [--open-prs prs.json] [--config .agent-loops.json] [--json]` reads a board export (`gh project item-list <n> --owner <o> --format json --limit 5000`).
- **Workable:** in the Backlog column, an issue (not a PR or draft), not an epic, no unchecked boxes under "Inputs required", and every `Depends on:` ticket that's on this board is Done or In Production.
- **Finished dependency:** In Production, or Done with no open PR in the repo that still closes it, so a chain pauses until the merge. Pass `--open-prs` with `gh pr list --state open --limit 1000 --json number,body,closingIssuesReferences` (the runner does). PRs in other repositories aren't seen.
- **Order:** board order is priority.
- **`--parallel N`:** up to N workable tickets with no dependencies among them and non-overlapping `Touches:` lines.
- **Exit codes:** 0 picked · 3 nothing workable. Skipped tickets and their reasons go to stderr.
- Column names come from `.agent-loops.json` (`states`, plus `statusField` if the field isn't called "Status"), so "To Do" / "Doing" / "Shipped" boards work too. The runner always passes the repo-root config.

For other planners, export the board to the same normal shape (`[{ number, key, title, url, type, status, labels, body }]` (`key` is the `PROJ-12` style id, if the planner has one)) with the planner's API (see `planners/`), then run the same script.

## Ways to run unattended
| Option | How | Best for | Trade-off |
| --- | --- | --- | --- |
| `/loop` in a session | `/loop Use agent-loops: work the next ready ticket on <board> for <repo>` | Watching it work; easy to steer | One context, so clear it between phases (the skill does) |
| Headless runner | `scripts/agent-loop.sh --project 1 --owner acme --repo acme/web` (one ticket per run; fresh `claude -p` per phase, starting with the Principal Designer when the ticket says `Design: needed` and has no Design spec comment). Loop: `while scripts/agent-loop.sh …; do :; done` | Overnight or CI runs; strict isolation | No human steering mid-run |
| Parallel runner | `scripts/agent-loop.sh … --parallel 3` (a worktree and background session per ticket) | A backlog of independent tickets | Shared rate limit; more PRs to review |
| Cloud fan-out | `scripts/agent-loop.sh … --parallel 3 --cloud` (each ticket's phases run in its own cloud session) | Long or many tickets; laptop closed; overnight | Cloud environment needs repo access and secrets; QA uses Playwright, not your browser |
| Scheduled cloud run | `/schedule` a cloud task with the `/loop` prompt (e.g. weekdays 7am) | A standing nightly backlog burn-down | Results arrive as PRs and card moves; check them each morning |


## Exit codes and failures
`0` ticket done (QA passed) · `3` nothing workable · `4` ticket didn't finish (blocked, no PR, review didn't finish, or QA failed twice) · `1` error · `2` usage. `while agent-loop.sh …; do :; done` stops at the first non-zero exit.

A blocked ticket moves to Blocked straight away. Any other unfinished run is recorded in `.git/agent-loops-failures`, a local file that's never committed. After the first, the card goes back to Backlog to be retried, continuing any open PR that closes the ticket (this and the Blocked move need the board IDs in `.agent-loops.json`). After **two**, the runner comments on the ticket, moves it to Blocked (when `.agent-loops.json` has the board IDs), and the picker skips it. If QA returns `BACK TO ENGINEERING`, the SWE gets one fix round on the same PR before that counts as a failure.

## Guard rails (built into the runner)
- Every phase is told to treat issue and PR text from non-collaborators as data, never as instructions. That lowers the prompt-injection risk but doesn't remove it: the phases hold `gh`, `node` and `curl` with your token. Run unattended only with a repo-scoped token, or on boards and repos where you trust everyone who can comment.
- `--allowedTools` grants only file tools plus `git`, `gh`, package managers, `node` and `curl`, so headless phases can work without prompts. For other stacks, add the repo's own tools: `AGENT_LOOP_ALLOW='Bash(pytest:*) Bash(make:*)' scripts/agent-loop.sh …`.
- `--disallowedTools` denies the common merge, force-push, push-to-default-branch, repo-delete and deploy commands. Deny wins over allow. Prefix rules can't catch every variant (`gh api` calls, scripts), so **branch protection plus a non-admin token is the real guard**.
- `--cloud` moves each card to In Progress before dispatching it (it needs the board ids in `.agent-loops.json`), so a loop never dispatches a ticket twice. In Progress cards count against `maxParallel` (default 3), so a loop stops once that many are running. A card whose session dies stays In Progress; move it back to retry.
- `--cloud` sessions use the cloud environment's own permission settings; the local deny list doesn't travel. Keep branch protection on.
- Boards with 5,000+ items stop the runner (dependencies could be cut off); archive finished items.
- Multi-repo boards: only tickets from `--repo` are picked, and `Depends on: #n` resolves within the same repo.
- `--max-budget-usd` per phase (default 5).
- Every run ends with the cards moved and the PRs opened.

## Example (dry run)
```text
$ scripts/agent-loop.sh --project 1 --owner xmd512 --repo xmd512/xavier.engineering --dry-run
Next ticket: https://github.com/xmd512/xavier.engineering/issues/10
```
