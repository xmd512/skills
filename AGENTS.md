# AGENTS.md

Orientation for coding agents. Claude Code also reads `CLAUDE.md`, which holds the conventions in more detail; the two files agree, and `CONTRIBUTING.md` is the source of truth for the rules.

## What this is
A marketplace of agent skills in the open [Agent Skills](https://agentskills.io) format, packaged as Claude Code plugins. Each skill is a `SKILL.md` an agent loads on demand. The list of skills is the table in `README.md`.

## Map
- `.claude-plugin/marketplace.json`: the catalog; one entry per plugin
- `plugins/<name>/`: one plugin, normally one skill
  - `.claude-plugin/plugin.json`: manifest
  - `skills/<name>/SKILL.md`: the skill, with optional `references/`, `scripts/` (tests in `scripts/test/`) and `templates/`
  - `evals/<case>/prompt.md` and `graders/*.md`: eval cases
  - `README.md`: what it does, install, an example run
- `scripts/validate.mjs`: spec and contribution-rule checks; `scripts/new-skill.mjs`: scaffold; tests in `scripts/test/`
- `docs/ARCHITECTURE.md`: components and decisions
- `docs/terminal-style.md`: how skills print in a terminal (open header, progress lines, marks, summary card); each skill's own copy is `references/output-style.md`
- `CONTRIBUTING.md`: the rules, the skill checklist, naming, evals

## Commands
```bash
npm run new -- <skill-name>          # scaffold a skill and register it
npm run check                        # unit tests, then the validator
npm run typecheck                    # type-check every script from its JSDoc types (first run installs the pinned compiler)
node scripts/validate.mjs --no-todo  # as CI runs it: also fails on scaffold placeholders
claude plugin validate --strict .    # Claude Code's manifest checks
claude plugin eval plugins/<name>    # run evals; spends the user's Claude credential, so ask first
```
Node 22, standard library only. There is no install step.

## Rules
Follow the numbered [contribution rules](CONTRIBUTING.md#contribution-rules) exactly; they apply to agents and people alike. They are not repeated here. Before you finish, go through the checklist in `.github/pull_request_template.md`.

Three things agents get wrong most often:
- Do not merge, and do not rename or remove a published skill without an issue.
- Do not invent facts, numbers, laws or example output. Leave it out and ask.
- Do not paste absolute paths from the machine you run on, usernames or credentials into any file or commit.

## Adding or changing a skill
Follow [Add a skill in five minutes](CONTRIBUTING.md#add-a-skill-in-five-minutes): scaffold, write the eval cases first, then `SKILL.md`, then run the checks. Validator messages name the file and say what to change; fix the cause, do not work around the check.
