# MCP gateway design: <team or company>

**Status:** Draft for review · **Owner:** <name> · **Reviewers:** security, platform, tool owners · **Date:** <date>

## 1. Summary
The problem, the decision this doc asks for, and the recommended approach, in 3–5 sentences.

## 2. Context and goals
- Who uses AI assistants and agents today, and which systems they reach.
- Goals (for example: one governed entry point, attributable access, audit trail).
- Non-goals.
- Constraints: compliance, data residency, IdP, budget (open question if unknown).

## 3. Inventory
The table from `references/inventory.md`. Secret values are always `<redacted>`. List findings, such as literal secrets or deprecated transports, with an owner for each.

## 4. Tool classification
| Server | Tool | Action class | Data sensitivity | Environments | Notes (free-form input, untrusted content) |
| --- | --- | --- | --- | --- | --- |

## 5. Auth matrix
| Role or agent | Tool group | Dev | Staging | Prod | Credential |
| --- | --- | --- | --- | --- | --- |
Identity source, how groups map to roles, service accounts (owner, scope, token lifetime), review cadence.

## 6. Gateway controls
- Allow-lists and per-tool policies
- Human approval: which tools, who approves, the timeout
- Rate limits and quotas
- Secrets handling
- Authorization (MCP authorization spec version; no token passthrough)
- Stdio servers: how they're sandboxed or fronted
- Routing policy: gateway vs. direct vendor integration, with reasons

## 7. Audit logging and monitoring
- Fields logged
- Never logged
- Storage, access and retention (confirm with security and legal)
- Alerts, and who receives them

## 8. Build vs. buy
The criteria table with each option scored. No vendor endorsements; cost is an open question unless provided.

## 9. Rollout
Stages, entry criteria, success metrics, rollback (from `references/rollout.md`). The date direct connections are disabled. Break-glass.

## 10. Risks
| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
Include prompt-injection exfiltration (untrusted read plus external send), over-broad service accounts, shadow servers, and the gateway as a single point of failure.

## 11. Open questions and decisions needed
Numbered, each with an owner.
