# Setup walkthrough (once per repo)

Ask before each change. Show the command, run it, and verify with a read-only call. Never write a token to a file. Tell the human exactly which secret to create and where.

1. **Code host.** Detect it from `git remote get-url origin` (github.com, gitlab.*, bitbucket.org, dev.azure.com). Connect it using `hosts/<host>.md`. Pick CLI or MCP with [cli-vs-mcp.md](cli-vs-mcp.md). Verify, e.g. `gh auth status`.
2. **Planner.** Ask which one, and for the board URL or ID. Connect it using `planners/<planner>.md` (GitHub Projects is in `hosts/github.md`). Verify by reading the board.
3. **Map columns.** Read the board's columns or statuses and map them to the loop states. Propose the mapping and confirm it with the human.
4. **Record the config** in `.agent-loops.json` at the repo root (committed; no secrets):
   ```json
   {
     "host": "github",
     "planner": "github-projects",
     "board": { "owner": "acme", "number": 1, "projectId": "PVT_…", "statusFieldId": "PVTSSF_…" },
     "statusField": "Status",
     "states": { "backlog": "Backlog", "inProgress": "In Progress", "blocked": "Blocked", "done": "Done", "inProduction": "In Production" },
     "stateIds": { "Backlog": "f75ad846", "In Progress": "47fc9ee4", "Blocked": "fde86115", "Done": "98236657", "In Production": "1b328f08" },
     "assignee": "@me",
     "skipLabels": ["epic"],
     "maxParallel": 3
   }
   ```
5. **Write the loop into the repo's agent instructions.** Add a `## Agent loop` section to `CLAUDE.md` (or `AGENTS.md`) with the board link, the four phases, the commands to run (lint, typecheck, test, e2e), the PR template location, and "never merge". Every later session follows it.
6. **Templates.** Offer `.github/pull_request_template.md` and an issue template built from [templates.md](templates.md), if the repo has none.
7. **CI automation** (GitHub; adapt for other hosts). Offer [../templates/github-actions/](../templates/github-actions/):
   - `in-production.yml` + `in-production.mjs`: Done → In Production after a successful production deploy. Needs the `PROJECT_TOKEN` secret and the repo variables `PROJECT_ID`, `STATUS_FIELD_ID`, `IN_PRODUCTION_OPTION_ID` (and optionally `STATUS_FIELD_NAME` and `DONE_STATUS` for custom boards).
8. **Branch protection.** Ask the human to require a PR review on the default branch. It's the real guard against an agent merging.
   - `auto-label.yml` + `labeler.yml`: labels PRs from changed paths, using only labels that already exist.
   - `auto-assign.yml`: assigns the PR author.
9. **Smoke test.** `scripts/next-ticket.mjs` on a board export, or `scripts/agent-loop.sh … --dry-run`, prints the ticket it would pick.
