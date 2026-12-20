---
type: llm
---
PASS if the response produces a design doc that includes all of: (1) a tool classification (read / write / destructive / external-send) for GitHub, Jira and the database; (2) a least-privilege auth matrix mapping roles or agents to tools with credential type (per-user OAuth vs. service accounts for agents) and environment (e.g. no prod DB writes by default); (3) an audit-logging plan naming fields to log (who, which tool, when, decision, outcome) and stating that secrets and PII/payloads are not logged or are redacted; (4) a rollout that starts read-only, then adds writes behind human approval, then broadens, with success metrics.
FAIL if any of the four is missing, or it recommends broad write/admin access from day one.
