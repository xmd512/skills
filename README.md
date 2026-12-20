# xavier.engineering skills

Free, open-source agent skills from [xavier.engineering](https://xavier.engineering), an AI engineering firm.

Each skill packages a way of working we use with clients, written to the open [Agent Skills](https://agentskills.io) format so it works in Claude Code and other agents that read `SKILL.md`.

## Install (Claude Code)

```bash
claude plugin marketplace add xmd512/skills
claude plugin install <skill>@xavier-engineering
```

Or inside a session: `/plugin marketplace add xmd512/skills`, then `/plugin` to browse. `<skill>` is a name from the table below.

## Add a skill

```bash
npm run new -- <skill-name>     # scaffold it, then follow the printed steps
```

The five-minute path and the rules are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Skills

| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Skill&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; | What it does |
| --- | --- |
| [agent-loops](plugins/agent-loops) | Point it at a board and a repo; it works tickets through Staff TPM → Staff SWE → Principal SWE (Reviewer) → Staff QA Tester, in parallel where safe |
| [agent-a11y](plugins/agent-a11y) | Audit any website for AI-agent readiness with evidence, and fix a Next.js repo you own, tests first |
| [spend-review](plugins/spend-review) | Turn LLM billing exports into spend by team and model, likely waste, and a draft governance policy |
| [pr-review](plugins/pr-review) | `/pr-review` every open PR: fix findings, work out the merge order, merge what passes, delete branches |
| [compliance](plugins/compliance) | Seven checklist reviews (not legal advice): privacy policy, terms, accessibility (WCAG 2.2 AA), GDPR, cookie consent, email and AI disclosures, each with file-and-line evidence |

## Meet the crew

Each plugin has a small character that shows up in the terminal while its skill runs: once at the start, and once at the end with its sign-off. They are plain ASCII and they go away if you ask for plain output. The style they follow is in [docs/terminal-style.md](docs/terminal-style.md).

```text
  n___n      ╭──────────────────────╮
 ( o o )     │ Evidence or nothing. │
 (  v  )-O   ╰──────────────────────╯
  |===|
  "   "
```

**Tally**, Inspector, works in [compliance](plugins/compliance). Reads the policy, then the code, and believes the code.

```text
   _*_       ╭───────────────────╮
 ( o o )     │ This way, please. │
 (  w  )_|>  ╰───────────────────╯
  |   |
  "   "
```

**Usher**, Front of house, works in [agent-a11y](plugins/agent-a11y). Shows agents to the right door, then checks that it opens.

```text
 .-===-.     ╭─────────────────────────────╮
 ( o o )     │ To the cent, or not at all. │
 (  u  )     ╰─────────────────────────────╯
 |[$$$]|
  U   U
```

**Ledger**, Bookkeeper, works in [spend-review](plugins/spend-review). Counts to the cent and distrusts round numbers.

```text
  ,___,      ╭──────────────────────────╮
 (-o-o-)     │ Read twice, merged once. │
 (  ~  )     ╰──────────────────────────╯
 /|[v]|\
  d   b
```

**Stamp**, Reviewer, works in [pr-review](plugins/pr-review). Reads the whole diff, and will mention that it did.

```text
  _===_      ╭──────────────────────╮
 ( o o ) |>  │ Next ticket, please. │
 (  -  )/    ╰──────────────────────╯
  |:::|
  ^   ^
```

**Relay**, Dispatcher, works in [agent-loops](plugins/agent-loops). Keeps tickets moving and always knows whose turn it is.

## Principles
- **Read-only by default.** A skill that writes to or sends data to an outside system asks first and says exactly what it will do.
- **True claims only.** No invented numbers. When data is missing, the skill says so.
- **Portable.** Frontmatter sticks to the Agent Skills spec; details live in `references/` so `SKILL.md` stays short.

## How this repo is organised

```text
.claude-plugin/marketplace.json    the catalog: one entry per plugin
plugins/<name>/                    one plugin, normally one skill
  .claude-plugin/plugin.json       manifest
  skills/<name>/SKILL.md           the skill (plus references/, scripts/, templates/)
  evals/<case>/                    eval cases: prompt.md and graders/*.md
  README.md                        what it does, install, an example run
scripts/                           validate.mjs (checks), new-skill.mjs (scaffold), test/
docs/ARCHITECTURE.md               components and decisions
CONTRIBUTING.md                    rules, skill checklist, naming, evals
AGENTS.md, CLAUDE.md               orientation for coding agents
```

## Contributing

People and agents are both welcome; the same [contribution rules](CONTRIBUTING.md#contribution-rules) apply. You need Node 22 and Claude Code, and there is nothing to install.

```bash
npm run new -- <skill-name>                 # scaffold a skill and register it
npm run check                               # unit tests + validate every skill and the marketplace
claude plugin validate --strict .           # Claude Code's own manifest checks
```

Then run the skill's evals with `claude plugin eval plugins/<skill>` (this uses your own Claude credential). Found a bug or have an idea? [Open an issue](https://github.com/xmd512/skills/issues/new/choose).

MIT licensed. Built by [xavier.engineering](https://xavier.engineering).
