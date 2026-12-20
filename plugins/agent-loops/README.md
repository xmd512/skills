# agent-loops

A ticket-to-production delivery loop for coding agents. Point it at a project board and a repo, and it works tickets through four phases until nothing workable is left:

1. **Staff TPM** sweeps the board for duplicate or conflicting work, then writes agent-ready tickets
2. **Staff Engineer** builds from the ticket with ATDD and opens a PR
3. **Principal Reviewer** reviews the diff, posts comments and fixes clear bugs
4. **Staff QA Tester** tests the running change (Playwright, Claude in Chrome, the real CLI, real requests) and moves the card to Done

Each phase starts fresh from a ticket or PR link and runs as its own subagent (`staff-tpm`, `staff-engineer`, `principal-reviewer`, `staff-qa-tester`). The ticket, the PR and the board are the only memory. Humans merge; CI moves cards to In Production after the production deploy.

## Install
```bash
claude plugin marketplace add xmd512/skills
claude plugin install agent-loops@xavier-engineering
```

## Use
- "Set up agent-loops for this repo": connects your code host (GitHub, GitLab, Bitbucket, Azure DevOps) and planner (GitHub Projects, Jira, Linear, Trello, ClickUp, Monday, Asana), maps the board columns, writes `.agent-loops.json` and offers CI templates.
- "Plan <new work> as tickets": the Staff TPM phase.
- "Run agent-loops on <board URL> for <repo>": works tickets until none are workable.
- Unattended. The scripts are installed with the plugin, not in your repo: ask the skill to run them, or find the path with `find ~/.claude/plugins -name agent-loop.sh`.
  ```bash
  skills/agent-loops/scripts/agent-loop.sh --project 1 --owner acme --repo acme/web           # one ticket, a fresh session per phase
  skills/agent-loops/scripts/agent-loop.sh --project 1 --owner acme --repo acme/web --parallel 3 # independent tickets in parallel worktrees
  skills/agent-loops/scripts/agent-loop.sh --project 1 --owner acme --repo acme/web --cloud      # each ticket in a cloud session
  ```

## Example run (dry run against a real board)
```text
$ scripts/agent-loop.sh --project 1 --owner xmd512 --repo xmd512/xavier.engineering --dry-run
Next ticket: https://github.com/xmd512/xavier.engineering/issues/10
```

## What's inside
- `skills/agent-loops/SKILL.md`: the loop
- `references/`: setup, QA playbook, templates (ticket, PR, blocked comment, QA report), run mode, parallelism and token efficiency, CLI vs MCP, one file per host and planner
- `scripts/`: `next-ticket.mjs` (picks the next workable ticket or a parallel-safe batch; unit-tested) and `agent-loop.sh` (headless runner)
- `templates/github-actions/`: Done → In Production on deploy, PR auto-label, PR auto-assign
- `agents/`: the four phase subagents
- `evals/`: `claude plugin eval` cases

## Guard rails
The loop never merges, deploys or force-pushes. The runner denies the common commands for these, but that's best-effort (and `--cloud` uses the cloud environment's own permissions): branch protection plus a non-admin token is the real guard. Merging is yours, by hand or by running `/pr-review`. Anyone who can comment on an issue or PR can put text in front of these phases, which hold your token. They are told to treat it as data, but that is no guarantee: run unattended only with a repo-scoped token or on trusted boards. Never invents facts, labels or prices; asks on the ticket instead. Never writes secrets to files.

MIT · Built by [xavier.engineering](https://xavier.engineering)
