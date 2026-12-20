# Provider exports and column names

Checked against official docs in December 2026. Most providers document API fields rather than CSV headers; a CSV built from those APIs (or a gateway's export) usually reuses the field names. **UNVERIFIED** means the docs don't list the column; inspect the real header row and use `--map` if needed.

The analyzer stops on decimal commas and on ambiguous date order (see `--date-order`) rather than guessing.

Before trusting totals, check the **unit** of the cost column (dollars vs cents) and the **currency**. If unsure, compare one day's total with the provider's console.

## Anthropic
Sources: [Usage and Cost Analytics API](https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api), [cost report (legacy)](https://platform.claude.com/docs/en/api/beta/organization/cost_report/retrieve), [messages usage report (legacy)](https://platform.claude.com/docs/en/api/beta/organization/usage_report/retrieve_messages).

| Concept | Field |
| --- | --- |
| Cost | `amount`, `currency` (cost report). The amount is in **cents** ([Cost API](https://platform.claude.com/docs/en/manage-claude/usage-cost-api#cost-api)). `analyze.mjs` detects this export (`amount` next to `cost_type`) and converts it. For other cents exports pass `--cost-unit cents`. |
| Model | `model` |
| Team | `workspace_id`; `api_key_id` (usage report) |
| Date | `starting_at` (bucket start) |
| Input / output | `uncached_input_tokens`, `output_tokens` |
| Cache read / write | `cache_read_input_tokens`; `cache_creation.ephemeral_5m_input_tokens`, `cache_creation.ephemeral_1h_input_tokens` (map one with `--map cache_creation=...`) |
| Requests | `requests` (analytics API only) |

Console CSV headers: **UNVERIFIED**.

## OpenAI
Source: [Usage and Costs API](https://developers.openai.com/api/reference/resources/organization/subresources/audit_logs/subresources/usage).

| Concept | Field |
| --- | --- |
| Cost | `amount.value`, `amount.currency` (costs endpoint, grouped by `line_item`) |
| Model | `model` |
| Team | `project_id`; `api_key_id`; `user_id` |
| Date | `start_time` (bucket, Unix seconds; the analyzer reads Unix timestamps) |
| Input / output | `input_tokens` (includes cached), `input_uncached_tokens`, `output_tokens` |
| Cache read / write | `input_cached_tokens`; `input_cache_write_tokens` |
| Requests | `num_model_requests` |

Dashboard CSV headers and an error column: **UNVERIFIED**.

## Google Cloud (Vertex AI / Gemini)
Source: [billing export, standard usage cost table](https://docs.cloud.google.com/billing/docs/how-to/export-data-bigquery-tables/standard-usage).

| Concept | Column |
| --- | --- |
| Cost | `cost`, `currency` (credits in `credits.amount`) |
| Model | no column; `sku.description` names the SKU (mapping to models **UNVERIFIED**) |
| Team | `project.id` / `project.name`, labels |
| Date | `usage_start_time` |
| Tokens | no token columns; `usage.amount` with `usage.unit` per SKU |

No API key, request or cache columns. Expect one row per SKU: map `--map model=sku.description` (or the flattened name) and say token checks can't run.

## AWS Bedrock
Sources: [CUR 2.0 line item columns](https://docs.aws.amazon.com/cur/latest/userguide/table-dictionary-cur2-line-item.html), [Bedrock cost management](https://docs.aws.amazon.com/bedrock/latest/userguide/cost-management.html), [IAM principal attribution](https://docs.aws.amazon.com/bedrock/latest/userguide/cost-mgmt-iam-principal-tracking.html).

| Concept | Column |
| --- | --- |
| Cost | `line_item_unblended_cost` (or `line_item_net_unblended_cost`), `line_item_currency_code` |
| Date | `line_item_usage_start_date` |
| Team | `line_item_usage_account_id`, cost-allocation tags, `line_item_iam_principal` (opt-in) |
| Usage | `line_item_usage_type`, `line_item_usage_amount` (tokens are rows by usage type, not columns) |

A model column name and the Bedrock usage-type strings: **UNVERIFIED**. Filter to Bedrock rows (`line_item_product_code`) first.

## Azure OpenAI / Foundry
Sources: [cost details fields](https://learn.microsoft.com/en-us/azure/cost-management-billing/automate/understand-usage-details-fields), [Foundry costs](https://learn.microsoft.com/en-us/azure/foundry/concepts/manage-costs).

| Concept | Column |
| --- | --- |
| Cost | `CostInBillingCurrency` (or `PreTaxCost` / `Cost`), `BillingCurrency`. The billing amount is preferred over `costInUsd`; a column named in USD is always labelled USD |
| Date | `Date` (older: `UsageDateTime`) |
| Model | no column; meters in `MeterName` / `ProductName` (token meter names **UNVERIFIED**) |
| Team | `ResourceGroup`, `ResourceName`, `SubscriptionName`, `CostCenter`, `Tags` |

Requests and errors live in Azure Monitor, not the cost export.

## OpenRouter
Source: [activity export](https://openrouter.ai/docs/cookbook/administration/activity-export). Exports spend, tokens and requests by model, API key or creator as CSV. Column headers: **UNVERIFIED**.

## AI gateways
- **Vercel AI Gateway** ([custom reporting](https://vercel.com/docs/ai-gateway/observability-and-spend/custom-reporting)): `total_cost`, `model`, `user`, `tag` (use case), `api_key_name`, `day`, `input_tokens`, `output_tokens`, `cached_input_tokens`, `cache_creation_input_tokens`, `request_count`. JSON report endpoint; CSV **UNVERIFIED**.
- **LiteLLM** ([cost tracking](https://docs.litellm.ai/docs/proxy/cost_tracking)): spend logs with `spend`, `model` / `model_group`, `team_id`, `api_key` (hashed), `user`, `prompt_tokens`, `completion_tokens`, `startTime`. Cache columns and CSV export **UNVERIFIED**.
- **Portkey, Helicone**: export columns **UNVERIFIED**.

## Analyzer aliases
Header names are lowercased with non-alphanumerics replaced by `_` before matching (`Amount (USD)` → `amount_usd`). The full alias lists, in priority order, are `ALIASES` in `scripts/analyze.mjs`. For the team dimension the priority is team → project → workspace → API key → user.
