# Parallelism and token efficiency

Parallel work is only a win when the pieces are independent. Coordination costs tokens and attention, so default to **one ticket at a time** and fan out when the conditions below hold.

## When to parallelise
| Situation | Do this |
| --- | --- |
| Independent tool calls (read 3 files, query the board and CI at once) | Send them **in one message**. Free parallelism. |
| Broad read-only search or research ("where is X used", "what do the docs say") | A **subagent** (Explore or general-purpose) that returns only the conclusion. Keeps file dumps out of your context. |
| Long command (full e2e suite, build, deploy wait) | Run it **in the background** and keep working; you're notified when it ends. Don't poll. |
| Review or QA of ticket A while building ticket B | **Pipeline**: run the Reviewer/QA phase as a background session or subagent on A's PR, **in its own worktree**, while the SWE starts B. |
| Several workable tickets with disjoint `Touches:` and no dependencies between them | **Separate sessions in separate git worktrees**, one ticket each (below). Cap at 3–4: they share one rate limit and a human reviews every PR. |
| Design for ticket B while ticket A is being built | **Pipeline**: the Principal Designer only reads the repo and writes to the ticket, so it can run in the background for the next `Design: needed` ticket. |
| Tiny tasks, shared files, or dependent tickets | **Sequential.** Parallel here causes merge conflicts and duplicated context. |

## Where to run each piece
Choose the cheapest place that can do the job. Every option hands over through a ticket or PR link, so any of them can pick up where another stopped.

| Where | Use it for | Watch out for |
| --- | --- | --- |
| **This session** | The ticket you're steering, and small fixes | Context fills up; clear it between phases |
| **Subagent** (Agent tool, background, `isolation: "worktree"` when editing) | Research, searches, and side tasks whose result fits in a paragraph | Starts cold; brief it fully |
| **Local background session** (`claude --bg -w <name>`) | A second or third independent ticket on this machine | Shares CPU, ports and rate limit |
| **Cloud session** (`claude --cloud "<task>"`, or `/schedule` for a recurring or timed run) | Long runs (full e2e or QA sweeps, big refactors), runs that must survive a closed laptop, and fanning out when the machine is busy | Needs the repo and secrets set up in the cloud environment. It can't drive *your* browser (no Claude in Chrome with your logins), so QA there uses Playwright. It hands back by pushing a branch or opening a PR; read the result there. |
| **Another agent your team already uses** (any hosted coding agent you can assign an issue or PR to) | Parallel capacity where it already exists | Same ticket template and guard rails; its PR still goes through Review and QA here |

Rule of thumb: keep the critical path local and steerable, and push the long, independent, verifiable work to the cloud.

## How
- **In-session subagent:** the Agent tool. Give a tight brief with paths, the question and the output format. Use `isolation: "worktree"` if it edits files, and run it in the background if you have other work.
- **Parallel sessions (Claude Code):** one per ticket, each in its own worktree:
  ```bash
  claude --bg -w issue-41 -n "issue-41" "Use agent-loops. Staff SWE for <ticket URL>."
  claude agents          # list them; `claude attach <id>` / `claude logs <id>` / `claude stop <id>`
  ```
  For a cloud session instead: `claude --cloud "Use agent-loops. Staff SWE for <ticket URL>. Open a PR when done."`. The cloud session clones the repo and works on its own machine. Follow it from `claude agents`, or read the PR it opens.
- **Runner:** `scripts/agent-loop.sh --parallel 3` picks a safe batch (`next-ticket.mjs --parallel 3`: workable, no dependencies among the batch, non-overlapping `Touches:`) and runs each ticket's phases in its own worktree, in the background.
- **Make tickets parallel-safe:** the Staff TPM adds a `**Touches:** path, path` line to every ticket (the directories or files it expects to change). A ticket without one runs alone.

## Token efficiency
- **Hand over links, not transcripts.** Each phase starts from a ticket or PR URL with a cleared context. Resuming costs one fetch, not a replay.
- **Load references on demand.** SKILL.md stays short; read `references/<host>.md` only for the tools in use.
- **Let scripts do deterministic work:** `next-ticket.mjs` picks tickets, `gh … --jq` trims JSON, and CI moves cards. The model shouldn't hand-parse board exports.
- **Read narrowly:** search before you read, read line ranges rather than whole files, and filter command output (`| tail`, `--jq`, `grep`).
- **Subagents return conclusions,** with a stated output format and length.
- **Right-size the model:** a smaller, faster model for mechanical phases (board sweeps, ticket picking, re-running QA checklists); the strongest model for design, engineering, review and security. Set it per phase with `--model`.
- **Budget caps:** `--max-budget-usd` per phase in the runner; `max_tickets` per run.
- **Don't re-derive:** decisions live on the ticket. Read them; don't rediscover them.
