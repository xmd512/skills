# Rollout

Each stage has entry criteria, scope, success metrics and a rollback. Move on only when the metrics hold. Don't invent targets: propose them as values the team confirms.

| Stage | Scope | Entry criteria | Success metrics (team sets the targets) | Rollback |
| --- | --- | --- | --- | --- |
| 0. Inventory and policy | No traffic. Inventory, classification, auth matrix approved | Design doc reviewed by security and the owners | Every server has an owner and a class; no literal secrets left in configs | n/a |
| 1. Read-only pilot | One pilot team, read tools only, through the gateway | Audit logging and alerts working end to end | Share of MCP traffic going through the gateway; zero secrets in logs; denials reviewed; pilot users can do their tasks | Turn off gateway routing; clients fall back to no MCP access |
| 2. Writes behind approval | Write tools for the pilot. Destructive and external-send tools need approval | Stage 1 metrics held for an agreed period | Approval turnaround time; approvals vs. denials; no unapproved writes in the logs | Remove write tools from the allow-list |
| 3. Broaden | More teams and agents via connector intake; agent service accounts | Intake and permission review running | Intake lead time; unused grants removed in each review; incidents by class | Freeze new grants; revert to the stage 2 allow-list |
| 4. Relax with evidence | Relax approval to allow only for specific low-risk write tools | Logs show those tools are safe | No rise in incidents after relaxing | Reinstate approval |

Also plan for:
- **Direct connections**: the date when direct MCP connections that bypass the gateway are disabled or blocked, and how that's enforced (managed client config, network policy).
- **Break-glass**: who can bypass the gateway in an incident, how it's logged, and how it's reviewed.
- **Re-inventory**: re-run the inventory regularly to catch shadow servers.
