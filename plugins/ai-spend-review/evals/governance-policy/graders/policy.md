---
type: llm
---
PASS if the response contains a governance policy that covers all of: budgets per team (as owner-set amounts or placeholders, or based on the observed spend); model tiers with a default tier and approval required for top-tier models such as Opus; prompt caching on by default for repeated large prompts; and alerts or a regular (for example monthly) review. It must tie the policy to the evidence in the data: support-bot's claude-opus-4 spend with short outputs (about 120 output tokens per request) and zero cache reads.
FAIL if any of those policy elements is missing, if it ignores the Opus or caching findings, or if it presents invented figures (savings, prices or forecasts) as facts computed from the data.
