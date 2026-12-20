# Classification, auth matrix and gateway controls

## Classify
| Action class | Examples | Default policy |
| --- | --- | --- |
| read | search issues, read files, `SELECT` on a read replica | allow for the roles that need it |
| write | create issue, comment, open PR, insert a row | allow after a pilot; approval at first |
| destructive | delete, drop, truncate, force-push, merge to main, change prod config, payments | deny by default; human approval, named roles only |
| external-send | email, Slack/Teams posts, webhooks, publishing, anything leaving the company | human approval; allow-list the destinations |

A tool that takes free-form input, such as arbitrary SQL or a shell command, takes the class of the worst thing it can do. Constrain it (read-only DB role, statement allow-list) or treat it as destructive.

Data sensitivity: public, internal, confidential, regulated (PII, PHI, payment data, credentials). Combine it with the class: a read tool over regulated data needs tighter scoping and logging than a write tool over public data.

Agent-specific risk: tool output can carry prompt injection. A read tool that ingests untrusted content (tickets, email, web pages) in the same session as an external-send tool can be used to exfiltrate data. Flag those pairs. Gate the send, or split them into separate sessions or agents.

## Auth matrix
| Role or agent | Tool group | Dev | Staging | Prod | Credential |
| --- | --- | --- | --- | --- | --- |
| Engineer | GitHub read | allow | allow | allow | per-user OAuth |
| Engineer | GitHub write (PRs, comments) | allow | allow | approve | per-user OAuth |
| Engineer | DB query | read-only; approve writes | read-only | read-only replica, row limit | per-user, via IdP-mapped DB role |
| CI review agent | GitHub read and comment | allow | allow | allow | service account, repo-scoped |
| Any | destructive tools | approve | approve | deny or break-glass | per-user only |

Rules:
- **Per-user OAuth** for people, so every call is attributable. Map IdP groups to roles; don't manage users in the gateway.
- **Service accounts for agents and bots**: one per agent, narrowly scoped, short-lived tokens, an owner on record. Never reuse a human's token or a shared admin key.
- **Separate environments**: different credentials for prod; no prod writes by default.
- Review the matrix on a schedule and when people change roles; remove unused grants.

## Gateway controls
- **Allow-list** servers, then tools within each server, then argument constraints (repos, projects, schemas, destinations). Deny by default.
- **Connector intake**: a request form covering the owner, purpose, tools, action classes, data sensitivity and credentials, then a permission review before anything goes on the allow-list. Pin the versions of local (stdio) servers and track their provenance.
- **Human approval** for destructive and external-send calls: show the tool, the arguments with secrets redacted, and the requester. Set a timeout that denies by default. Log the approver.
- **Rate limits and quotas** per user, agent and tool; circuit breakers for failing upstreams.
- **Secrets**: kept in a secret manager, injected at the gateway, rotated. Clients hold gateway credentials only, never upstream secrets. Never in committed config.
- **Authorization (HTTP transports)** per the [MCP authorization spec, 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization):
  - OAuth 2.1 with PKCE.
  - MCP servers publish OAuth 2.0 Protected Resource Metadata (RFC 9728).
  - Clients send resource indicators (RFC 8707), and servers **validate that each token's audience is them**.
  - Client ID Metadata Documents are preferred for client registration; Dynamic Client Registration is deprecated.
  - Validate `iss` per RFC 9207.
  - Use scope step-up for extra permissions.
  - Tokens never go in query strings.
- **No token passthrough.** A gateway that calls upstream APIs gets its own upstream tokens and must not forward the client's token. A proxy that uses a static client ID with third-party authorization servers must get the user's consent for each dynamically registered client (the confused-deputy rule). See the [security best practices](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices).
- **Stdio servers** are outside the OAuth flow: the spec says they take credentials from the environment. Run them in a sandbox with least-privilege environment variables, or front them with the gateway as a remote server.
- **Audit logging.** Log:
  - timestamp, request ID and session ID
  - user, agent or service account, and the client
  - server, tool, and action class
  - argument *shape*, or a hash or allow-listed fields
  - policy decision (allow, deny, approve), the rule matched, and the approver
  - outcome, error, latency, and response size

  **Never log** secrets, tokens, auth headers, raw payloads or results with PII, or full prompts by default. Keep logs append-only and access-controlled. Set retention with security and legal; don't assume a period.
- **Monitoring and alerts**:
  - spikes in denials or errors
  - approval timeouts
  - unusual volume per identity
  - first use of a destructive tool
  - a new or unknown server appearing in an inventory re-run
  - tokens nearing expiry
- **Routing policy**: decide which connectors go through the gateway and which stay direct vendor integrations, for example a vendor's own governed connector. Record the reason for each.

## Build vs. buy
Score every option (self-built, open-source gateway, managed product) on the same rows. Don't name or endorse vendors or quote prices unless the team supplies them.

| Criterion | Question |
| --- | --- |
| Controls coverage | Does it cover everything in this file that the design needs? |
| Identity | Does it integrate with your IdP and support per-user OAuth plus service accounts? |
| Spec support | Which MCP protocol and authorization spec versions, and which transports? |
| Deployment and data | Self-hosted or hosted? Data residency, and where logs live. |
| Audit export | Can logs go to your SIEM, in which format? |
| Operations | Who runs, patches and is on call for it? What's the availability target? |
| Extensibility | Custom policies and approval flows. |
| Lock-in and exit | Can policies and logs be exported? |
| Cost | Licence and infrastructure. Leave as an open question unless provided. |
