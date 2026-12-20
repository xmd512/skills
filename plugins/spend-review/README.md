# spend-review

Reads LLM billing and usage CSV exports on your machine and tells you where the money goes: spend by team, project or API key, by model, by use case and by day. It flags likely waste with the evidence (a top-tier model on short outputs, zero prompt-cache reads on large inputs, runaway days, high error rates) and drafts a one-page AI spend governance policy: budgets, model tiers, approvals, caching defaults, alerts and a monthly review.

Every figure comes from your data. When a column is missing (say, no team column), the report names it and skips that breakdown instead of guessing.

Works with exports from Anthropic, OpenAI, Google Vertex AI, AWS Bedrock, Azure OpenAI, OpenRouter and gateways such as LiteLLM or Vercel AI Gateway. Column names are auto-mapped; unusual ones can be mapped with `--map`.

## Install
```bash
claude plugin marketplace add xmd512/skills
claude plugin install spend-review@xavier-engineering
```

## Use
- "Where is our AI spend going? Here's the export: ~/Downloads/usage-2026-11.csv"
- "Which teams and models cost the most this month, and what looks wasteful?"
- "Draft an AI spend governance policy from these billing CSVs."

The data never leaves your machine: the skill runs a local, zero-dependency Node script and nothing is uploaded.

Run the analyzer directly:
```bash
node skills/spend-review/scripts/analyze.mjs <file.csv>... [--group team,model] [--json] [--map field=Column] [--top-tier <regex>] [--cost-unit cents|dollars] [--date-order dmy|mdy]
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

## Example chat output

An illustrative run, written by hand to show the format. The figures are those of the synthetic fixture in the example above (`multi-team.csv`), not a real bill. In a terminal the fenced parts are monospace and the rest is ordinary text. Ask for "plain" or "quiet" output to drop the card, Ledger, the progress lines and the emoji.

> Where is our AI spend going? Here's the export: multi-team.csv

💰 **spend-review**

```text
╭────────────────────────────────────────────────────────────╮
│ spend-review                            Ledger, Bookkeeper │
│ target  multi-team.csv (11 rows)                           │
│ mode    read-only: local files, nothing uploaded           │
│ note    every figure comes from the data                   │
╰────────────────────────────────────────────────────────────╯

 .-===-.     ╭────────────────────────────────╮
 ( o o )     │ 11 rows. Counting all of them. │
 (  u  )     ╰────────────────────────────────╯
 |[$$$]|
  U   U
```

`[■□□□] 1/4  Locating the export files (multi-team.csv)`

`[■■□□] 2/4  Reading the header row and the cost unit`

`[■■■□] 3/4  Running the analyzer`

`[■■■■] 4/4  Reading the breakdowns and the waste checks`

Total: 146.63 USD · 2026-11-01 to 2026-11-03 (3 days with data)

```text
By team / project / key (column "team")
                                         USD   Share
platform  █████████████████░░░        131.25   89.5%
support   █░░░░░░░░░░░░░░░░░░░         12.75    8.7%
growth    ░░░░░░░░░░░░░░░░░░░░          2.63    1.8%
────────────────────────────────────────────────────
Total                                 146.63
```

```text
By model (column "model")
                                                USD   Share
claude-opus-4    █████████████████░░░        124.85   85.1%
claude-sonnet-4  █░░░░░░░░░░░░░░░░░░░         12.75    8.7%
claude-haiku-4   ░░░░░░░░░░░░░░░░░░░░          6.40    4.4%
gpt-4o-mini      ░░░░░░░░░░░░░░░░░░░░          2.63    1.8%
───────────────────────────────────────────────────────────
Total                                        146.63
```

👀 **worth a look** · model-tier: claude-opus-4 is a top-tier model with 124.85 USD (85.1% of spend), averaging 150 output tokens per request (short: at most 500).
- Verify: whether a smaller tier handles these tasks.

👀 **worth a look** · no-caching: claude-opus-4 read 0 cached tokens across 7,380,000 input tokens (6,000 per request), costing 124.85 USD.
- Verify: whether these requests repeat a prefix that prompt caching could cover.

Checks not run
- runaway: needs more than 3 days with data
- errors: needs errors

Columns not found
- use_case: spend by use case skipped
- errors: error-rate check skipped

```text
Check         Result
────────────────────────────────────────────────────────────────
model-tier    flagged
no-caching    flagged
runaway       not run: needs more than 3 days with data
errors        not run: needs errors
────────────────────────────────────────────────────────────────
Total: 146.63 USD · 2026-11-01 to 2026-11-03
```

```text
 .-===-.     ╭────────────────────────────────────────╮
 ( o o )     │ 2 things to verify. Figures are exact. │
 (  u  )     │ To the cent, or not at all.            │
 |[$$$]|     ╰────────────────────────────────────────╯
  U   U
```

2 likely-waste items to verify; 2 checks not run.

Next steps
1. Test a smaller model tier on the platform team's short-output requests.
2. Check whether those requests share a prefix worth caching.
3. Export more than 3 days, with an errors column, so the other two checks can run.

spend-review on multi-team.csv: total 146.63 USD over 2026-11-01 to 2026-11-03; largest team platform at 131.25 (89.5%); 2 items to verify; 2 checks not run.

```text
╭────────────────────────────────────────────────────────────╮
│ spend-review                                    2026-12-20 │
│ files   multi-team.csv · 2026-11-01 to 2026-11-03          │
│ total   146.63 USD                                         │
│ top     team platform 131.25 (89.5%)                       │
│ checks  2 flagged · 0 nothing flagged · 2 not run          │
│ figures from the export, unrounded · checked by Ledger     │
╰────────────────────────────────────────────────────────────╯
```

## What's inside
- `skills/spend-review/SKILL.md`: the workflow
- `references/`: provider export columns with sources, waste heuristics and thresholds, the policy template
- `scripts/analyze.mjs`: CSV parser, column mapping, breakdowns and waste checks (unit-tested with `node:test`, synthetic fixtures)
- `evals/`: `claude plugin eval` cases (team and model totals, a missing team column, a governance policy)

## Guard rails
Asks before writing pasted CSV to a temporary file. Rows with more cells than the header are left out with a warning, and a trailing `Total` row is skipped only when it equals the sum of the rows above.

Read-only: never changes provider settings, keys or budgets, and never sends data anywhere. Never invents numbers, teams or savings. Doesn't name individuals or print secrets from the data (emails, key-like values, raw `api_key` columns are masked; `user` / `user_id` values are shown as `user #1`, `user #2`).

MIT · Built by [xavier.engineering](https://xavier.engineering)
