# AI spend governance policy template

Keep it to one page. Fill every `<...>` from the user or the data; leave a placeholder when neither says. Link each rule to the finding that motivated it ("Why" lines).

---

**AI spend and model use policy: <organisation>**
Owner: <name or role> · Effective: <date> · Review: monthly

## 1. Scope
Applies to all paid LLM and AI API usage: <providers seen in the data>, including keys used by services, jobs and individuals.

## 2. Ownership and attribution
- Every API key, project or workspace has a named budget owner and belongs to one team.
- Usage that can't be attributed to a team is not allowed. Why: <e.g. "the export has no team column, so spend couldn't be split by team">.

## 3. Budgets
| Team | Monthly budget | Observed in data (reference only) |
| --- | --- | --- |
| <team> | <set by owner> | <spend from the report, with its period> |
- Alert the owner at 50%, 80% and 100% of budget. At 100%, new high-tier usage needs approval.

## 4. Model tiers
| Tier | Models | Use for | Approval |
| --- | --- | --- | --- |
| Small (default for high volume) | <e.g. Haiku, mini, Flash> | Classification, extraction, routing, short replies | None |
| Mid (default) | <e.g. Sonnet, GPT-4o class> | Most product and internal work | None |
| Top | <e.g. Opus, o-series, Pro> | Hard reasoning, long-form, agentic coding | Budget owner approves per use case |
- New models or providers need approval from <platform/security owner> before use in production.
- Why: <e.g. "claude-opus-4 is 85% of spend with ~150 output tokens per request">.

## 5. Efficiency defaults
- Prompt caching on by default for repeated prefixes (system prompts, tool definitions, shared documents). Why: <e.g. "zero cache reads on 7.4M input tokens">.
- Batch APIs for non-urgent bulk jobs where the provider offers them.
- Set max output tokens and retry limits with backoff on every job.

## 6. Alerts
- Daily spend per team above <3×> its trailing 7-day median → alert the owner. Why: <runaway finding, if any>.
- Error rate above <5%> of requests → alert the owning team.

## 7. Review
- Monthly: re-run the spend review, compare to budgets, revisit tier assignments and approvals.
- Quarterly: update the model tier table as providers release new models.

---

Notes for the drafter:
- Budget amounts, alert percentages and approvers are the organisation's decisions. Propose, mark as proposals, and don't present observed spend as a recommended budget.
- Drop sections the organisation already covers elsewhere; keep the policy short enough to read.
