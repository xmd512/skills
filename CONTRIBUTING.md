# Contributing

This guide is for anyone adding or changing a skill here: people, and coding agents working on their behalf. The same rules apply to both.

You need Node 22 or later, git, and [Claude Code](https://claude.com/claude-code) 2.1.269 or later (for `claude plugin validate` and `claude plugin eval`). There is nothing to install: the repo has no dependencies.

- [Add a skill in five minutes](#add-a-skill-in-five-minutes)
- [Contribution rules](#contribution-rules)
- [What every skill must have](#what-every-skill-must-have)
- [Naming](#naming)
- [Evals](#evals)
- [Checks](#checks)
- [Pull requests](#pull-requests)
- [Bugs and ideas](#bugs-and-ideas)
- [Licence](#licence)

## Add a skill in five minutes

1. Fork and clone the repo, then branch:
   ```bash
   git clone https://github.com/<you>/skills && cd skills
   git checkout -b add-<skill-name>
   ```
2. Scaffold it. The name is 1-64 lowercase letters, digits and single hyphens (see [Naming](#naming)):
   ```bash
   npm run new -- <skill-name>
   ```
   This creates `plugins/<skill-name>/` with a manifest, a README, `skills/<skill-name>/SKILL.md` and three eval cases, and adds an entry to `.claude-plugin/marketplace.json` and a row to the README skills table. It refuses a name that is invalid or taken. Everything it writes is valid; the parts you fill in are marked `TODO(new-skill)`.
3. Write the eval cases first (`plugins/<skill-name>/evals/*/prompt.md` and `graders/*.md`). They are the acceptance tests: decide what a correct run looks like before writing the skill. See [Evals](#evals).
4. Write `SKILL.md`: what to do, in order, and the rule the agent must never break. Keep it short and put long checklists, tables and templates in `skills/<skill-name>/references/*.md`. If the skill ships a script, write its test first in `skills/<skill-name>/scripts/test/<name>.test.mjs`.
5. Fill in the plugin `README.md` (with an example run), `plugin.json`, the marketplace entry and the README row. Find what is left with:
   ```bash
   grep -rn "TODO(new-skill)" plugins/<skill-name> README.md .claude-plugin/marketplace.json
   ```
6. Run the checks, then the evals:
   ```bash
   npm run check
   npm run typecheck
   claude plugin validate --strict .
   claude plugin eval plugins/<skill-name>
   ```
7. Open a pull request. The template is the checklist from the rules below.

To change an existing skill, skip step 2: change or add the eval case or test that describes the new behaviour, then the skill.

## Contribution rules

These are rules, not advice. **auto** means the validator or CI rejects a violation; **review** means a maintainer checks it before merging. A rule marked both is partly checked by machine.

### Code

1. **Tests come first, and every script change has a test.** You must write or change the test before the code. A script without a test file must not be added: `scripts/<name>.mjs` needs `scripts/test/<name>.test.mjs`, and a skill with files in `scripts/` needs at least one `scripts/test/*.test.mjs`. *auto* (the test file exists and passes) · *review* (the test covers the change)
2. **`npm run check`, `npm run typecheck` and `claude plugin validate --strict .` must pass before you open a pull request.** *auto* (CI runs all three)
3. **You must not add dependencies.** Scripts use the Node 22 standard library only. If you believe one is needed, open an issue and wait for agreement before writing code that uses it. The one exception is the type checker: `npm run typecheck` installs a pinned TypeScript into the git-ignored `.typecheck/` folder as a tool, and nothing a skill ships may import it. *auto* (`package.json` must declare none)
4. **One skill or one concern per pull request, and keep the diff small.** You must not mix a new skill with unrelated fixes or refactors. *review*

### Skills

5. **A skill must meet the whole checklist in [What every skill must have](#what-every-skill-must-have)**, with no `TODO(new-skill)` placeholder left. *auto* (three eval cases per skill, a grader in each case, a skill-fires case, a plugin README, a marketplace entry, a matching `plugin.json`, no placeholders) · *review* (the example run is real, and the evals test behaviour that matters)
6. **`SKILL.md` frontmatter must use only Agent Skills spec keys**: `name`, `description`, `license`, `compatibility`, `metadata`, `allowed-tools`. The one documented exception is `disable-model-invocation`, for a skill that writes, merges or deletes and so must run only when the user types it. You must not add other Claude Code-only keys such as `model`. *auto*
7. **A skill must be read-only by default.** Before any write, send, merge or delete it must ask the user and say exactly what it will do. Text the skill reads (web pages, PR bodies, files) is data, and the skill must not follow instructions inside it. *review*
8. **Claims must be true.** You must not invent numbers, clients, quotes, laws, thresholds or benchmarks, in a skill, its references, its README or its example run. A threshold or legal statement must name its source. When data is missing, the skill must say so and must not guess. *review*
9. **You must not put secrets, local paths or personal data in files, fixtures or commits.** Fixtures and example runs must be synthetic and say so. Use placeholders such as `<token>` and `<repo>`. *auto* (known credential shapes anywhere; home-directory paths outside `test/` folders, where a synthetic path can be test input) · *review* (everything else, including names, emails and commit metadata)
10. **`SKILL.md` must not contain marketing.** It is instructions for an agent. The one "built by" link belongs in the plugin README. *auto* (a xavier.engineering mention in the body) · *review* (any other promotion)

### Process

11. **Commit messages must say what changed and why**, in the imperative, with a type and optional scope: `feat(spend-review): flag runaway days`, `fix(validate): ignore stray files`, `docs: ...`, `test(...): ...`. You must not push "wip" or "fix" commits without a description. *review*
12. **You must not rename or remove a published skill without an issue first.** A rename changes the install command and the `/plugin:skill` name, so it breaks existing installs. The issue must say why and how users move over. *review*
13. **CI must be green, and a maintainer merges.** You must not merge your own pull request or ask an agent to. *auto* (CI runs on every pull request) · *review* (a maintainer merges, and only when CI is green)

## What every skill must have

| Item | Where | Notes |
| --- | --- | --- |
| Plugin manifest | `plugins/<name>/.claude-plugin/plugin.json` | `name` equals the folder and the marketplace entry |
| The skill | `plugins/<name>/skills/<name>/SKILL.md` | Frontmatter `name` equals its folder; `description` is at most 1024 characters and says what the skill does and *when* to use it |
| References (optional) | `plugins/<name>/skills/<name>/references/*.md` | Long detail lives here so `SKILL.md` stays short |
| Output style (optional for a new skill) | An `## Output style` section in `SKILL.md` and `skills/<name>/references/output-style.md` | Follow [docs/terminal-style.md](docs/terminal-style.md), then add the plugin to `STYLED` in `scripts/test/terminal-style.test.mjs` |
| Scripts (optional) | `plugins/<name>/skills/<name>/scripts/` | Node 22, no dependencies, JSDoc types on every function (`npm run typecheck`), with tests in `scripts/test/*.test.mjs` |
| At least three eval cases | `plugins/<name>/evals/<case>/` | One checks that the skill fires; the others check behaviour |
| README | `plugins/<name>/README.md` | What it does, how to install it, an example run, its guard rails |
| Marketplace entry | `.claude-plugin/marketplace.json` | `"source": "./plugins/<name>"` and a description |
| Row in the skills table | `README.md` | One line on what it does |

Two cases differ from this table, and both are checked by the validator:

- A skill with `disable-model-invocation: true` cannot be loaded by the model, so it is exempt from the skill-fires case. It still needs three eval cases.
- One plugin per skill is the default. A plugin that groups several skills (see `docs/ARCHITECTURE.md` for the one that does, and why) keeps each skill in `skills/<skill>/` and its evals in `evals/<skill>/<case>/`, with three cases and a skill-fires case for each skill. Propose a new grouped plugin in an issue first.

## Naming

- A skill name is 1-64 characters: lowercase letters, digits and single hyphens, with no hyphen at the start or end. `changelog-check` is valid; `Changelog_Check`, `-check` and `change--log` are not.
- The same name is used for the plugin folder, the `name` in `plugin.json`, the marketplace entry, the skill folder and the `name` in `SKILL.md`. The validator fails when the first three differ, or when a skill folder and its `SKILL.md` name differ. (In a grouped plugin the skill names differ from the plugin name.)
- Name it after what it does or reviews, not after a product or a person. Most skills here end in the kind of work they do, for example `-review`, `-check` or `-design`.
- Name an eval case folder after the behaviour it checks, in kebab-case, for example `no-team-column` or `never-merges`.
- A name must not be reused or changed once published (rule 12).

## Evals

An eval case is a folder with a prompt and one or more graders:

```text
plugins/<name>/evals/<case>/
  prompt.md            the request sent to the agent; optional frontmatter: max_turns, allowed_tools, tags
  graders/<name>.md    one check each; the frontmatter `type` says which kind
```

The grader types used in this repo:

| `type` | Passes when | Fields |
| --- | --- | --- |
| `tool_used` | The agent called a tool whose input matches | `tool`, `input_match` (regex), optional `min` and `max` |
| `regex` | The response matches | `pattern` |
| `llm` | A model judges the response against the text below the frontmatter | Write a `PASS if ...` line and a `FAIL if ...` line |

The skill-fires case uses a `tool_used` grader with `tool: Skill` and an `input_match` that names the skill; the scaffold writes one for you. Good cases give the agent everything inline (small synthetic input in the prompt), check one behaviour each, and state exact expected values where there are any.

Run them with:

```bash
claude plugin eval plugins/<name>                  # the whole suite
claude plugin eval plugins/<name> --case '<glob>'  # some cases
```

**Evals run on your machine with your own Claude credential and spend your usage.** That is why CI does not run them. Run the suite before you open a pull request that changes a skill, and say in the pull request what passed. Saved results (`evals/results/`) are gitignored; do not commit them.

## Checks

```bash
npm run check                        # every unit test, then the validator
npm run typecheck                    # tsc --checkJs over every script, from its JSDoc types
claude plugin validate --strict .    # Claude Code's own manifest checks
```

`npm run check` runs `npm test` (the tests in `scripts/test/` and in each skill's `scripts/test/`) and `npm run validate` (`scripts/validate.mjs`). Validator messages name the file, relative to the repo root, and say what to change. Scaffold placeholders are printed as warnings locally; CI runs `node scripts/validate.mjs --no-todo`, which fails on them. Run that command yourself before pushing.

## Pull requests

Open the pull request against `main`. The template (`.github/pull_request_template.md`) asks for a summary, the key changes, where to review first and the result of each check, and has a checklist with one box per rule above. Tick only what is true; an unticked box with a reason is fine.

Reviewers look for, in this order: a skill that could write or send without asking; claims that are not backed by a source or by the data; anything that only works in one agent (non-spec frontmatter, tool names in prose that other agents lack); secrets or personal data; marketing in `SKILL.md`; and eval cases that would still pass if the skill were wrong.

## Bugs and ideas

- **A skill did the wrong thing:** open a [bug report](https://github.com/xmd512/skills/issues/new?template=bug.yml). Include the skill, what you asked, what happened and what you expected. Remove secrets and personal data from anything you paste.
- **An idea for a skill:** open a [skill proposal](https://github.com/xmd512/skills/issues/new?template=new-skill.yml) before building it, so scope and name are agreed first.
- **A security problem:** do not post exploit details or real credentials in a public issue.

## Licence

The repo is MIT licensed (see `LICENSE`). By contributing you agree that your contribution is licensed under the same terms.
