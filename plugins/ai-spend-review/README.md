# ai-spend-review

Reads LLM billing and usage CSV exports on your machine and tells you where the money goes: spend by team, project or API key, by model, by use case and by day. It flags likely waste with the evidence (a top-tier model on short outputs, zero prompt-cache reads on large inputs, runaway days, high error rates) and drafts a one-page AI spend governance policy: budgets, model tiers, approvals, caching defaults, alerts and a monthly review.

Every figure comes from your data. When a column is missing (say, no team column), the report names it and skips that breakdown instead of guessing.

Works with exports from Anthropic, OpenAI, Google Vertex AI, AWS Bedrock, Azure OpenAI, OpenRouter and gateways such as LiteLLM or Vercel AI Gateway. Column names are auto-mapped; unusual ones can be mapped with `--map`.

## Install
```bash
claude plugin marketplace add xmd512/skills
claude plugin install ai-spend-review@xavier-engineering
```

## Use
- "Where is our AI spend going? Here's the export: ~/Downloads/usage-2026-11.csv"
- "Which teams and models cost the most this month, and what looks wasteful?"
- "Draft an AI spend governance policy from these billing CSVs."

The data never leaves your machine: the skill runs a local, zero-dependency Node script and nothing is uploaded.

Run the analyzer directly:
```bash
node skills/ai-spend-review/scripts/analyze.mjs <file.csv>... [--group team,model] [--json] [--map field=Column] [--top-tier <regex>] [--cost-unit cents|dollars] [--date-order dmy|mdy]
```
Exit codes: 0 ok, 1 data error, 2 usage.

## Example run (synthetic data)
The fixture below is synthetic test data, not a real bill.
```text
$ node analyze.mjs test/fixtures/multi-team.csv --group team,model
AI spend report
Files: multi-team.csv (11 rows)
Period: 2026-11-01 to 2026-11-03 (3 days with data)
Total: 146.63 USD
Tokens and requests: input 15,465,000 · output 1,699,500 · cache read 3,700,000 · cache write 160,000 · requests 7,430

By team / project / key (column "team")
  platform        131.25   89.5%
  support          12.75    8.7%
  growth            2.63    1.8%

By model (column "model")
  claude-opus-4          124.85   85.1%
  claude-sonnet-4         12.75    8.7%
  claude-haiku-4           6.40    4.4%
  gpt-4o-mini              2.63    1.8%

By day (column "date")
  2026-11-01         48.75   33.2%
  2026-11-02         51.30     35%
  2026-11-03         46.58   31.8%

By team + model
  platform / claude-opus-4         124.85   85.1%
  support / claude-sonnet-4         12.75    8.7%
  platform / claude-haiku-4          6.40    4.4%
  growth / gpt-4o-mini               2.63    1.8%

Likely waste
- model-tier: claude-opus-4 is a top-tier model with 124.85 USD (85.1% of spend), averaging 150 output tokens per request (short: at most 500). Check whether a smaller tier handles these tasks.
- no-caching: claude-opus-4 read 0 cached tokens across 7,380,000 input tokens (6,000 per request), costing 124.85 USD. Enable prompt caching for repeated prefixes.

Checks not run
- runaway: needs more than 3 days with data
- errors: needs errors

Columns not found
- use_case: spend by use case skipped
- errors: error-rate check skipped
```

## What's inside
- `skills/ai-spend-review/SKILL.md`: the workflow
- `references/`: provider export columns with sources, waste heuristics and thresholds, the policy template
- `scripts/analyze.mjs`: CSV parser, column mapping, breakdowns and waste checks (unit-tested with `node:test`, synthetic fixtures)
- `evals/`: `claude plugin eval` cases (team and model totals, a missing team column, a governance policy)

## Guard rails
Asks before writing pasted CSV to a temporary file. Rows with more cells than the header are left out with a warning, and a trailing `Total` row is skipped only when it equals the sum of the rows above.

Read-only: never changes provider settings, keys or budgets, and never sends data anywhere. Never invents numbers, teams or savings. Doesn't name individuals or print secrets from the data (emails, key-like values, raw `api_key` columns are masked; `user` / `user_id` values are shown as `user #1`, `user #2`).

MIT · Built by [xavier.engineering](https://xavier.engineering)
