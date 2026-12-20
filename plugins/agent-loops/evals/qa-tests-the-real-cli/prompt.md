---
max_turns: 8
allowed_tools: [Skill, Read, Glob, Grep]
---
You're the Staff QA Tester for a PR that adds a `--json` flag to our `acme` CLI's `status` command. Acceptance criteria: `acme status --json` prints valid JSON with `ok` and `version`; invalid flags exit non-zero with a helpful message. Give me your QA plan: the exact commands you'd run and what you'd check. Don't run anything.
