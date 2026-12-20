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
| Evals not in CI | They cost model credits and need a credential | Regressions are caught when evals are run before a release |
