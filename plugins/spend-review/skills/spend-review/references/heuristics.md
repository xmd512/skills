# Waste heuristics

All thresholds live in `THRESHOLDS` in `scripts/analyze.mjs`. They're deliberately conservative: each flag is a lead to check with the team, not a verdict.

| Check | Fires when | Needs | Can't tell you |
| --- | --- | --- | --- |
| `model-tier` | A model matching the top-tier pattern takes ≥ 10% of spend, and (if `requests` and `output_tokens` exist) averages ≤ 500 output tokens per request. Without those columns it still flags on share and says the output check couldn't run. | `model` | Whether the task needs the model's reasoning. Short output can still be hard (classification of tricky inputs, tool calls). |
| `no-caching` | A model has ≥ 1,000,000 input tokens, zero cache-read tokens and (if `requests` exists) ≥ 2,000 input tokens per request on average. | `model`, `input_tokens`, `cache_read` | Whether prompts share a prefix. Caching helps only for repeated prefixes; some providers cache automatically above a minimum prompt length, so zero reads may also mean prompts are below that minimum or vary from the start. |
| `runaway` | A team's (or total) daily spend is ≥ 3× the median of its previous up to 7 days, with at least 3 days of history and the day costing ≥ 10 in the data's currency. | `date` | Whether the spike was planned (a backfill, an eval run, a launch). |
| `errors` | Errors are ≥ 5% of requests for a team (or model). | `requests`, `errors` | Whether errors were billed; most providers don't bill failed requests, but retries of partial work cost money. |

## Top-tier pattern
Default regex (case-insensitive): Claude Opus, GPT-4 (original and Turbo), GPT-4.5, GPT-5 (not mini or nano), o1 and o3 (not mini), Gemini Pro and Ultra, Mistral Large. Model lineups change often: when the data has models the pattern doesn't know, pass `--top-tier '<regex>'` and state the pattern you used.

## Integrity rules
- Totals are sums of the cost column; breakdowns are sums of the same rows, so they add up to the total (to the cent, allowing rounding).
- Rows whose cost cell isn't a number are skipped and counted, never filled in.
- Blank cells are unknown, not zero: a check that needs them is skipped for that model or team and listed under "Checks not run" (the model-tier check still flags on share, without the output figure).
- A token, request or error total is stated only when every row has a value.
- A row with more cells than the header is left out with a warning, because its columns have shifted.
- A trailing row labelled `Total` is left out only when its amount equals the sum of the rows above; otherwise it is counted and the report says so.
- Mixed currencies, in a currency column or as symbols in cost cells, stop the run (exit 1): split the files by currency.
- The text report is a rendering of the analysis object. A unit test checks that every number in it appears in the analysis.
