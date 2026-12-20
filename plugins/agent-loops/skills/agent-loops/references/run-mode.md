# Run mode

"Run agent-loops on <board URL> for <repo>" means: keep picking the next workable ticket and take it through the phases until nothing is workable or the budget runs out.

## Picking tickets
`scripts/next-ticket.mjs <board.json> [--parallel N] [--json]` reads a board export (`gh project item-list <n> --owner <o> --format json --limit 500`).
- **Workable:** in the Backlog column, an issue (not a PR or draft), not an epic, no unchecked boxes under "Inputs required", and every `Depends on:` ticket that's on this board is Done or In Production.
- **Order:** board order is priority.
- **`--parallel N`:** up to N workable tickets with no dependencies among them and non-overlapping `Touches:` lines.
- **Exit codes:** 0 picked · 3 nothing workable. Skipped tickets and their reasons go to stderr.
- Column names come from `.agent-loops.json` (`states`), so "To Do" / "Doing" / "Shipped" boards work too.

For other planners, export the board to the same normal shape (`[{ number, title, url, type, status, labels, body }]`) with the planner's API (see `planners/`), then run the same script.

## Ways to run unattended
| Option | How | Best for | Trade-off |
| --- | --- | --- | --- |
| `/loop` in a session | `/loop Use agent-loops: work the next ready ticket on <board> for <repo>` | Watching it work; easy to steer | One context, so clear it between phases (the skill does) |
| Headless runner | `scripts/agent-loop.sh --project 1 --owner acme --repo acme/web` (one ticket per run; fresh `claude -p` per phase). Loop: `while scripts/agent-loop.sh …; do :; done` | Overnight or CI runs; strict isolation | No human steering mid-run |
| Parallel runner | `scripts/agent-loop.sh … --parallel 3` (a worktree and background session per ticket) | A backlog of independent tickets | Shared rate limit; more PRs to review |
| Cloud fan-out | `scripts/agent-loop.sh … --parallel 3 --cloud` (each ticket's phases run in its own cloud session) | Long or many tickets; laptop closed; overnight | Cloud environment needs repo access and secrets; QA uses Playwright, not your browser |
| Scheduled cloud run | `/schedule` a cloud task with the `/loop` prompt (e.g. weekdays 7am) | A standing nightly backlog burn-down | Results arrive as PRs and card moves; check them each morning |


## Guard rails (built into the runner)
- `--disallowedTools` denies `gh pr merge`, force-pushes, repo deletion and production deploys at the tool level, not just in the prompt.
- `--max-budget-usd` per phase (default 5).
- If no PR appears after the Engineer phase, the runner stops for that ticket. The ticket is usually Blocked with a comment.
- Two failures on one ticket: move it to Blocked with the failure output and move on.
- Every run ends with the cards moved and the PRs opened.

## Example (dry run)
```text
$ scripts/agent-loop.sh --project 1 --owner xmd512 --repo xmd512/xavier.engineering --dry-run
Next ticket: https://github.com/xmd512/xavier.engineering/issues/32
```
