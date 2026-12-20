---
name: spend-review
description: Analyse LLM and AI API spend from billing, cost or usage CSV exports (Anthropic, OpenAI, Google Vertex AI / Gemini, AWS Bedrock, Azure OpenAI, OpenRouter, LiteLLM, Vercel AI Gateway or other AI gateways) and draft an AI spend governance policy. Use whenever someone shares or points to an AI billing or usage export and asks where the money goes, wants spend broken down by team, project, API key, model, use case or day, asks to find AI cost waste (oversized models, no prompt caching, runaway jobs, retries), or asks for AI budgets, model tiering, approval rules or an AI spend or model governance policy.
license: MIT
compatibility: Needs Node.js 22+ to run scripts/analyze.mjs (no dependencies). Works offline; reads local CSV files only.
metadata:
  author: xavier.engineering
  version: "0.1.0"
---

# spend-review

Turn LLM billing or usage exports into a spend report with evidence, then a short governance policy. **Every figure you state must come from the data.** If a column is missing, say which one and skip that breakdown; never estimate, extrapolate or invent teams, prices or savings.

## 1. Locate the data (local only)
- Use the CSV paths the user gives, or look for `*.csv` in the folder they name. Confirm which files to read if there are several.
- If the CSV is pasted into the chat, ask the user to confirm before writing it to a temporary file (scratchpad or OS temp dir), unless they have already said you may. Then analyse that file and delete it. If they decline, ask for a file path instead. Keep the rows unchanged, except that API keys or secrets must be replaced with distinct placeholders before writing.
- Read locally. Never upload, send or paste the data into an external service. Don't ask for real billing data in examples; use the user's files only.
- No export yet? Point to [references/providers.md](references/providers.md) for where each provider's export lives and which grouping (workspace, project, API key) gives team attribution.

## 2. Check the schema
Read the header row. The analyzer maps common column names automatically (aliases per provider in [references/providers.md](references/providers.md)). If a needed column has an unusual name, map it with `--map field=Column` (fields: `cost`, `model`, `team`, `use_case`, `date`, `input_tokens`, `output_tokens`, `cache_read`, `cache_creation`, `requests`, `errors`, `currency`).

Check the cost column's unit (dollars or cents) and currency; [references/providers.md](references/providers.md) notes providers whose amounts may be in cents. Only the Anthropic cost report is converted automatically; otherwise pass `--cost-unit cents|dollars`, which applies to every file in the run, so analyse files with different units separately. Watch for exports that aren't one row per model and day (for example cloud bills with one row per SKU or meter and no model column). Say so, and map what you can rather than guessing.

## 3. Run the analyzer
```bash
node <skill-dir>/scripts/analyze.mjs <file.csv>... [--group team,model] [--json] [--map field=Column] [--top-tier <regex>] [--cost-unit cents|dollars] [--date-order dmy|mdy]
```
- Text report by default; `--json` for the full analysis object.
- `--group team,model` adds a combined breakdown (dimensions: `team`, `model`, `use_case`, `day`).
- `--top-tier` overrides the built-in pattern for top-tier models when the model list has moved on.
- `--date-order` is needed when slash, dash or dot dates could be read either way (`01/11/2026`). Ask the user; don't pick one.
- Relay the report's warnings. Rows with more cells than the header are left out. A trailing `Total` row is skipped only when it equals the sum of the rows above; otherwise it is counted, so ask whether it is a summary.
- The script stops on decimal commas (`0,25`) and dot grouping (`1.234,56`). Ask for a re-export; don't rewrite the numbers.
- If some rows state no currency and others do, the total is left unlabelled. Say so.
- There is no bare `total` cost alias; if that column really is spend, pass `--map cost=total`.
- Exit codes: 0 ok, 1 data error (message says what), 2 usage. Fix the input or flags, don't work around the error by hand.
- If Node isn't available, compute the same sums yourself and show the arithmetic.

## 4. Interpret
Report, in this order and only where the columns exist:
1. **Total** and period, currency if stated (else say it isn't).
2. **Spend by team / project / API key**, **model**, **use case**, **day**, highest first with share of total.
3. **Likely waste**, each with its evidence from the report:
   - *Model tier*: a top-tier model with a large share of spend and short outputs. Suggest testing a smaller tier on those tasks.
   - *No caching*: zero cache-read tokens on a model with large inputs per request. Suggest prompt caching for repeated prefixes (system prompts, tool definitions, documents).
   - *Runaway*: a day at a multiple of its trailing median. Ask what ran that day.
   - *Errors*: high error rate; check retries and failing jobs.
   Thresholds and what each check can't tell you: [references/heuristics.md](references/heuristics.md). Present these as things to verify, not conclusions.
4. **Assumptions and gaps**: list every column the report says is missing, what that skipped, and which checks didn't run.

Keep the report short: tables and bullets, no figures beyond those in the analyzer output. Don't project monthly totals or savings unless the user asks, and then label them as estimates with the formula.

## 5. Draft the governance policy (when asked, or offer it)
Fill [references/policy-template.md](references/policy-template.md): owners, budgets per team, model tiers and approvals, caching defaults, alerts, monthly review. Tie each rule to a finding from step 4. Budget amounts are the user's decision: leave placeholders, or show observed spend as a reference point, labelled as such.

## Output style

Templates, Ledger (this plugin's character) and its allowed lines: [references/output-style.md](references/output-style.md). Output is append-only text; everything drawn goes in a fenced code block and fits 72 columns.

- **Start, once:** the title line, the header card (skill, character, files, read-only, the standing note) and Ledger's greeting.
- **Before each step:** one progress line, for example `[■■■□□] 3/5  Running the analyzer`. A question for the user is plain text, never in a bubble.
- **Report:** each breakdown as an aligned table with a bar beside the exact figure; likely waste as `👀 worth a look` items with the analyzer's evidence; then the check scoreboard, the verdict, next steps, one plain sentence and the share card.
- **Figures:** copy every amount, share and count character for character. No rounding, no added currency symbol, no bar in place of a number; totals stay exact.
- **Restraint:** Ledger appears at most three times (start, first warning or waste item, ending; a stamp replaces the last when nothing is flagged). Styling never replaces or hides a required element, and a bubble never holds a figure that is not in the report.
- **Plain output:** if the user asks for plain, quiet or json-like output, drop the card, Ledger, the clean-run stamp, the share card, the progress lines and all emoji. If box characters will not render, use the ASCII characters in the reference.

## Guard rails
- Read-only. Don't change provider settings, keys or budgets; recommend and let the user act.
- Don't name individual people from user or email columns in the summary unless asked; aggregate to team or key.
- Never print API keys or secrets that appear in the data. The script masks emails, key-like values, raw `api_key` columns, and numbers the people in `user` / `user_id` columns as `user #1` and so on (distinct values stay distinct rows); quote its labels, not the raw cells.
