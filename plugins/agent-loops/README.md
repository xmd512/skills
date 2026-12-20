# agent-loops

A ticket-to-production delivery loop for coding agents. Point it at a project board and a repo, and it works tickets through four phases until nothing workable is left:

1. **Staff TPM** sweeps the board for duplicate or conflicting work, then writes agent-ready tickets
2. **Staff SWE** builds from the ticket with ATDD and opens a PR
3. **Principal SWE (Reviewer)** reviews the diff, posts comments and fixes clear bugs
4. **Staff QA Tester** tests the running change (Playwright, Claude in Chrome, the real CLI, real requests) and moves the card to Done

Each phase starts fresh from a ticket or PR link and runs as its own subagent (`staff-tpm`, `staff-swe`, `principal-swe`, `staff-qa-tester`). The ticket, the PR and the board are the only memory. Humans merge; CI moves cards to In Production after the production deploy.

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

## Example chat output

An illustrative run, written by hand to show the format. The board, tickets and pull requests are made up; this is not output from a real run. In a terminal the fenced parts are monospace and the rest is ordinary text. Ask for "plain" or "quiet" output to drop the card, Relay, the progress lines and the emoji.

> Run agent-loops on the Web board for example/shop

🚦 **agent-loops**

```text
╭────────────────────────────────────────────────────────────╮
│ agent-loops                              Relay, Dispatcher │
│ target  Web board · example/shop                           │
│ mode    opens PRs and moves cards; never merges or deploys │
│ note    the ticket, the PR and the board are the memory    │
╰────────────────────────────────────────────────────────────╯

  _===_      ╭──────────────────────────╮
 ( o o ) |>  │ 2 ready. #42 goes first. │
 (  -  )/    ╰──────────────────────────╯
  |:::|
  ^   ^
```

```text
#42  Add CSV export to orders
TPM ■───> SWE ■───> Reviewer □───> QA □───> Done □
```

`[■■□□] 2/4  #42 SWE: building from the ticket, tests first`

PR opened: `<pr url for #57>`

`[■■■□] 3/4  #42 Reviewer: reading the diff against the ticket`

`[■■■■] 4/4  #42 QA: exercising the running change`

QA report posted on #57. Card moved to Done.

```text
#43  Show price with tax
TPM ■───> SWE ■───> Reviewer □───> QA □───> Done □
```

`[■■□□] 2/4  #43 SWE: building from the ticket, tests first`

#43 is Blocked: the ticket does not say which tax rate applies.

```text
  _===_      ╭───────────────────────────────╮
 ( O O ) |>  │ #43 is Blocked. It needs you. │
 (  -  )/    ╰───────────────────────────────╯
  |:::|
  ^   ^
```

```text
Ticket  Title                     Moved to     PR    Note
────────────────────────────────────────────────────────────────────────
#42     Add CSV export to orders  Done         #57   QA report posted
#43     Show price with tax       Blocked      -     needs: the tax rate
────────────────────────────────────────────────────────────────────────
Done 1 · Blocked 1 · In Progress 0 · PRs opened 1
Stopped: nothing else is workable.
```

```text
  _===_      ╭───────────────────────────╮
 ( O O ) |>  │ 1 to Done. #43 needs you. │
 (  -  )/    │ Next ticket, please.      │
  |:::|      ╰───────────────────────────╯
  ^   ^
```

Next steps
1. Merge #57 yourself, or run `/pr-review`.
2. Answer the tax-rate question on #43.

agent-loops on the Web board for example/shop: 1 ticket to Done, 1 Blocked, 1 PR opened; stopped because nothing else is workable.

```text
╭────────────────────────────────────────────────────────────╮
│ agent-loops                                     2026-12-20 │
│ target  Web board · example/shop                           │
│ Done 1 · Blocked 1 · PRs opened 1                          │
│ top     #43 needs the tax rate                             │
│ the loop never merges; that is yours · checked by Relay    │
╰────────────────────────────────────────────────────────────╯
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
