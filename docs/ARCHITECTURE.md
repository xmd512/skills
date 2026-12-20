# Architecture

## Components
- **Marketplace** (`.claude-plugin/marketplace.json`): the catalog Claude Code reads after `claude plugin marketplace add xmd512/skills`.
- **One plugin per skill** (`plugins/<name>/`): installable on its own as `<name>@xavier-engineering`. A plugin holds `skills/<name>/SKILL.md`, optional `references/`, `scripts/`, `templates/`, and `evals/`.
- **Validator** (`scripts/validate.mjs`): checks portability rules the runtime doesn't enforce (Agent Skills spec names, description length, allowed keys) and that every plugin folder is listed. CI also runs `claude plugin validate --strict`.
- **Evals**: `claude plugin eval` cases per plugin. A Skill-fired grader (`tool_used: Skill`) plus behaviour graders (`regex`, `llm`). They're run locally or on demand, not on every push, because they spend model credits.

## Decisions
| Decision | Why | Trade-off |
| --- | --- | --- |
| One plugin per skill | Users install only what they need; versions are independent | More manifests |
| `compliance` is one plugin with seven skills | The reviews are used together and point at each other; one install, one version | Breaks the one-per-skill rule; its evals are grouped as `evals/<skill>/<case>/` and `scripts/test/compliance-plugin.test.mjs` checks each skill has its cases |
| Spec-only frontmatter | Skills work in other agents and upload to claude.ai | Can't use Claude Code–only keys like `model`. One exception: `disable-model-invocation`, so a skill that writes or merges runs only when the user types it |
| No npm dependencies | Nothing to audit or update | A small hand-written frontmatter reader |
| One terminal output style, copied into each skill (`docs/terminal-style.md` is canonical; each skill has `references/output-style.md`) | Runs are recognisable and readable in a terminal; a plugin installed alone still has its templates | The templates are repeated per skill; `scripts/test/terminal-style.test.mjs` checks width, emoji placement, severity words and each character |
| Evals not in CI | They cost model credits and need a credential | Regressions are caught when evals are run before a release |

## Contribution flow
1. `npm run new -- <skill-name>` (`scripts/new-skill.mjs`) writes `plugins/<name>/` (manifest, README, `SKILL.md`, three eval cases, one of which checks that the skill fires) and registers the plugin in the marketplace and the README table. It refuses a name that is invalid or already used by a plugin or a skill, and writes nothing in that case. If the marketplace file is not in the two-space JSON layout it writes, or the README has no skills table, it leaves that file alone and prints the entry to add.
2. The contributor writes the eval cases, then the skill. Everything the scaffold writes is valid; the parts to fill in carry the marker `TODO(new-skill)`.
3. `scripts/validate.mjs` runs two sets of checks: `validateRepo` (marketplace, manifests and Agent Skills frontmatter) and `checkRules` (the contribution rules marked *auto* in `CONTRIBUTING.md`: eval cases per skill, a test for every script, no dependencies, credential shapes, home-directory paths, no built-by link in `SKILL.md`). Each message names a file relative to the repo root and says what to change.
4. Locally the validator prints leftover placeholders as warnings and exits 0, so a fresh scaffold passes `npm run check`. CI adds `node scripts/validate.mjs --no-todo`, which fails on them, so a stub cannot be merged.
5. Evals are run by the contributor with their own credential and reported in the pull request. A maintainer reviews the rules a machine can't check and merges.

| Decision | Why | Trade-off |
| --- | --- | --- |
| The scaffold edits the marketplace and README itself | A new plugin that isn't listed fails the validator, so the output would not pass otherwise | It only appends, and only when it can do so without reformatting; otherwise the step is manual |
| Rules live in `CONTRIBUTING.md`; `AGENTS.md` and `CLAUDE.md` point to them | One list for people and agents, so the copies can't drift | An agent has to open a second file |
| Placeholders warn locally and fail in CI | The scaffold's output is checkable straight away, and stubs still can't ship | Two validator modes |
