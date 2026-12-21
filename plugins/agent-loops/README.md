# agent-loops

A ticket-to-production delivery loop for coding agents. Point it at a project board and a repo, and it works tickets through six phases until nothing workable is left:

1. **Staff TPM** sweeps the board for duplicate or conflicting work, then writes agent-ready tickets
2. **Principal Designer** writes a design spec on the ticket before any code: flow, every state, mobile-first layout, accessibility and design acceptance criteria. Only for tickets that change something a person sees; optional frames in Figma or Claude Design when one is connected
3. **Staff SWE** builds from the ticket (and its design spec) with ATDD and opens a PR
4. **Principal SWE (Reviewer)** reviews the diff, posts comments and fixes clear bugs
5. **Principal Security Engineer** threat-models the change and reviews it before QA, with user data first: the diff (white-box), then the PR's preview as a signed-in test user and as an outsider (grey-box, black-box), then the defences (logging, limits, least privilege). Covers the OWASP Top 10 and AI and agent threats such as prompt injection, over-powered tools and data exfiltration. A short, high-yield list, not a full audit
6. **Staff QA Tester** tests the running change (Playwright, Claude in Chrome, the real CLI, real requests), checks it against the design spec, and moves the card to Done

Each phase starts fresh from a ticket or PR link and runs as its own subagent (`staff-tpm`, `principal-designer`, `staff-swe`, `principal-swe`, `principal-security-engineer`, `staff-qa-tester`). The ticket, the PR and the board are the only memory. Humans merge; CI moves cards to In Production after the production deploy.

## Install
```bash
claude plugin marketplace add xmd512/skills
claude plugin install agent-loops@xavier-engineering
```

## Use
- "Set up agent-loops for this repo": connects your code host (GitHub, GitLab, Bitbucket, Azure DevOps) and planner (GitHub Projects, Jira, Linear, Trello, ClickUp, Monday, Asana), maps the board columns, writes `.agent-loops.json` and offers CI templates.
- "Plan <new work> as tickets": the Staff TPM phase.
- "Write the design spec for <ticket>": the Principal Designer phase.
- "Security-review <PR>": the Principal Security Engineer phase.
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

An illustrative run, written by hand to show the format. The board, tickets and pull requests are made up; this is not output from a real run. In a terminal the fenced parts are monospace and the rest is ordinary text. Ask for "plain" or "quiet" output to drop the header, the progress lines and the emoji.

> Run agent-loops on the Web board for example/shop

```text
── agent-loops ─────────────────────────────────────────────────
  target  Web board · example/shop
    mode  opens PRs and moves cards; never merges or deploys
    note  the ticket, the PR and the board are the memory
```

```text
#42  Add CSV export to orders
TPM ■─> Design ■─> SWE □─> Review □─> Security □─> QA □─> Done □
```

`✓ 2/6  #42 Designer wrote the spec (5 states, 6 criteria)`

`✓ 3/6  #42 SWE opened the PR (6 files, 9 tests)`

PR opened: `<pr url for #57>`

`✓ 4/6  #42 Reviewer approved the diff (2 findings fixed)`

`✓ 5/6  #42 Security cleared the change (1 finding fixed)`

`✓ 6/6  #42 QA passed the running change (11 checks)`

QA report posted on #57. Card moved to Done.

```text
#43  Show price with tax
TPM ■─> Design ■─> SWE □─> Review □─> Security □─> QA □─> Done □
```

`x 2/6  #43 Designer stopped (1 blocker)`

#43 is Blocked: the ticket does not say which tax rate applies.

```text
Ticket   Title                    Moved to     PR    Note
────────────────────────────────────────────────────────────────────────
#42      Add CSV export to orders Done         #57   QA report posted
#43      Show price with tax      Blocked      -     needs: the tax rate
────────────────────────────────────────────────────────────────────────
Done 1 · Blocked 1 · In Progress 0 · PRs opened 1
Stopped: nothing else is workable.
```

```text
── agent-loops ─────────────────────────────── 2026-12-20 ──
agent-loops on shop: 1 of 2 to Done, 1 Blocked
   board  2 tickets: 1 Done, 1 Blocked, 0 open
     PRs  1 opened, 0 merged: merging is yours
   marks  x 1 blocker  o 0 worth a look  * 1 clear
     run  * x
    time  38m
── agent-loops ──────────────────────────── safe to share ──
```

Also:
- Answer the tax-rate question on #43.

Next: run `/pr-review` to merge #57

## What's inside
- `skills/agent-loops/SKILL.md`: the loop
- `references/`: setup, QA playbook, design and security playbooks, templates (ticket, design spec, PR, blocked comment, security review, QA report), run mode, parallelism and token efficiency, CLI vs MCP, one file per host and planner
- `scripts/`: `next-ticket.mjs` (picks the next workable ticket or a parallel-safe batch; unit-tested) and `agent-loop.sh` (headless runner)
- `templates/github-actions/`: Done → In Production on deploy, PR auto-label, PR auto-assign
- `agents/`: the six phase subagents
- `evals/`: `claude plugin eval` cases

## Guard rails
The loop never merges, deploys or force-pushes. The runner denies the common commands for these, but that's best-effort (and `--cloud` uses the cloud environment's own permissions): branch protection plus a non-admin token is the real guard. Merging is yours, by hand or by running `/pr-review`. Anyone who can comment on an issue or PR can put text in front of these phases, which hold your token. They are told to treat it as data, but that is no guarantee: run unattended only with a repo-scoped token or on trusted boards. The security phase attacks only the PR's preview or a local build with test accounts, never production or a third party, and it is a short high-yield review, not a penetration test or a compliance audit. Never invents facts, labels or prices; asks on the ticket instead. Never writes secrets to files.

MIT · Built by [xavier.engineering](https://xavier.engineering)
