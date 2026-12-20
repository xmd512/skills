# CLAUDE.md: xavier.engineering skills

## What this is
A Claude Code plugin marketplace (`.claude-plugin/marketplace.json`, name `xavier-engineering`). Each skill ships as its own plugin under `plugins/<skill>/` so people install only what they need. One exception: `plugins/compliance/` groups seven related checklist skills (`skills/<skill>/`, evals in `evals/<skill>/<case>/`).

## Stack
Node 22 (scripts only, no dependencies). Claude Code ≥ 2.1.269 for `claude plugin eval`.

## Structure
- `.claude-plugin/marketplace.json`: lists every plugin (`source: "./plugins/<name>"`)
- `plugins/<name>/.claude-plugin/plugin.json`: plugin manifest (`name` equals the folder)
- `plugins/<name>/skills/<name>/SKILL.md`: the skill. Concise; detail goes in `references/*.md`
- `plugins/<name>/evals/<case>/{prompt.md,graders/*.md}`: eval cases (`claude plugin eval`)
- `plugins/<name>/README.md`: what it does, install, an example run
- `scripts/validate.mjs`: Agent Skills spec checks (+ `scripts/test/`)
- `docs/ARCHITECTURE.md`: layout and decisions
- `docs/terminal-style.md`: how skills print in a terminal (open header, progress lines, marks, summary card); each skill's own copy is `references/output-style.md`

## Commands
`npm run check` · `npm run typecheck` · `claude plugin validate --strict .` · `claude plugin eval plugins/<name>`

## Conventions
- `SKILL.md` frontmatter: only spec keys (`name`, `description`, `license`, `compatibility`, `metadata`, `allowed-tools`). `name` is kebab-case and matches the folder; `description` is ≤ 1024 chars and says *when* to use it.
- Every skill: at least 3 eval cases (one checks that the skill fires; others check behaviour), a README with an example run, and a marketplace entry.
- Read-only by default; confirm before any write or send. Never write secrets to files.
- Adding a skill: write the eval cases first (ATDD), then `SKILL.md` and references, then add it to the marketplace and the README table. `npm run check` must pass.

## Avoid
- Claude Code–only frontmatter keys (they break portability)
- Marketing in `SKILL.md`. The one "built by xavier.engineering" link belongs in the README.

## Contributing
- The numbered contribution rules in `CONTRIBUTING.md` are binding for agents too; follow them and the checklist in `.github/pull_request_template.md`. `AGENTS.md` is the short orientation for agents that don't read this file.
- `npm run new -- <skill-name>` (`scripts/new-skill.mjs`) scaffolds a skill and registers it in the marketplace and the README table. Replace every `TODO(new-skill)`; CI runs `node scripts/validate.mjs --no-todo`.
- `scripts/validate.mjs` also enforces the rules marked *auto* in `CONTRIBUTING.md`. A skill with `disable-model-invocation: true` is exempt from the skill-fires eval case.
