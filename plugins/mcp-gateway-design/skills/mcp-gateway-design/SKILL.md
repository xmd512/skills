---
name: mcp-gateway-design
description: Plan an MCP gateway and write it up as a design doc. Use whenever someone wants to design, plan or review an MCP gateway or MCP proxy; govern or restrict which MCP servers and tools AI assistants and agents may use; set up MCP authentication, OAuth, permissions, service accounts or audit logging; inventory or audit the MCP servers configured across a team or company (.mcp.json, claude_desktop_config.json, Cursor or VS Code mcp.json), including spotting secrets in those configs; write an MCP access policy or allow-list; or roll out MCP and AI tool access safely, including when asked to "just give everyone access to all MCP tools".
license: MIT
compatibility: Works in any agent that can read files. The inventory script needs Node 22+ and has no dependencies. Read-only; it never contacts MCP servers.
metadata:
  author: xavier.engineering
  version: "0.1.0"
---

# mcp-gateway-design

An MCP gateway is a single, governed entry point through which AI assistants and agents reach company tools and data over the Model Context Protocol. It authenticates the user or agent, checks which tools and actions they may use, and records what happened, in one place instead of in every connector.

This skill produces a **design doc** the team can review. It is read-only: it reads config files and asks questions. It never calls MCP tools, changes configs, or sends anything. Anything that writes or sends needs the team's design review.

## Ground rules
- **Never print secrets.** Show env var, header and token *keys* only. If a value is pasted into the chat, refer to it as `<redacted>` and recommend rotating it. Don't write secrets to files.
- Don't invent facts about the team's systems, vendors or numbers. Mark unknowns as open questions.
- Least privilege is the default. If asked to grant everyone everything, explain the risk and offer a fast, safe alternative (step 6) instead of writing an allow-all policy.

## Steps

### 1. Inventory
Find every MCP server and the tools each exposes.
- **From config files**: stay in the user's project (don't `cd`) and run the script by absolute path: `node "<this skill's directory>/scripts/inventory.mjs" [paths...] [--json]`, where the directory is the folder holding this SKILL.md (in Claude Code: `${CLAUDE_SKILL_DIR}`). With no paths it checks the known Claude Code, Claude Desktop, Cursor, VS Code and Copilot locations under the current directory and home. It prints name, transport, command or host, scope and secret *keys*, and flags possible literal secrets and deprecated transports. A password in a URL or a token-shaped value is a literal secret: report it and recommend rotating it. Every other flag is a *possible* secret, including a value under a secret-like name or flag (a limit such as `MAX_TOKENS` can match): confirm it with the owner before asking them to rotate anything. File locations and formats: [references/inventory.md](references/inventory.md).
- **Pasted configs**: parse them the same way by hand. Redact every value of `env`, `headers`, URL userinfo and query strings, and credentials inside `args` (for example a DSN password).
- **Interview** when there are no files: which assistants and agents, which systems, who uses them, which environments, how they authenticate today.
- List each server's tools (from its docs or the team). Note who owns the server and whether it is first-party, vendor-hosted or community.

### 2. Classify every tool
For each tool record the **action class**: read, write, destructive (delete, drop, force-push, payments, prod changes) or external-send (email, chat posts, webhooks, anything leaving the company). Also record **data sensitivity** (public, internal, confidential, regulated/PII) and **environment** (dev, staging, prod). The highest class a server exposes sets its default risk. Rubric: [references/controls.md](references/controls.md#classify).

### 3. Least-privilege auth matrix
Rows are roles and agents; columns are tools or tool groups; cells give allow, approve or deny, plus the credential and environment. Prefer per-user OAuth so actions are attributable to a person. Use dedicated, narrowly scoped **service accounts for agents and bots**, never a human's token. Separate prod from non-prod. Template and guidance: [references/controls.md](references/controls.md#auth-matrix).

### 4. Gateway controls
Specify, per server and tool:
- **Allow-lists**: servers and tools not listed are denied. Have a connector intake and permission review process for adding new ones.
- **Per-tool policy**: argument constraints (repos, projects, schemas), read-only database roles, row limits.
- **Human approval** for destructive and external-send tools.
- **Rate limits** per user, agent and tool.
- **Secrets**: kept in a secret manager and injected by the gateway; never in committed config.
- **Authorization** for HTTP servers per the MCP authorization spec (OAuth 2.1, protected resource metadata, resource indicators, audience-bound tokens). The gateway gets its own upstream tokens; it never passes client tokens through. Stdio servers take credentials from the environment.
- **Audit logging**: who, which agent, which tool, the decision, the outcome and latency. Never log secrets, tokens or raw payloads containing PII.
- **Monitoring and alerts**: denials, approval timeouts, error spikes, unusual volume, new servers appearing.
- **Routing policy**: which connectors go through the gateway and which use a direct vendor integration, and why.

Details and spec links: [references/controls.md](references/controls.md#gateway-controls).

### 5. Build vs. buy
Compare a self-built gateway, an open-source gateway and a managed product on the same criteria: required controls covered, identity-provider integration, deployment model and data residency, audit export, operational load, lock-in and exit. State trade-offs neutrally. Don't endorse vendors or quote prices; leave pricing as an open question. Criteria: [references/controls.md](references/controls.md#build-vs-buy).

### 6. Rollout order
1. **Read-only first**: a small pilot group, read tools only, full audit logging.
2. **Writes behind approval**: add write tools with human approval; destructive and external-send tools stay approval-gated.
3. **Broaden**: more teams and agents through the intake process, with relaxed approval only where the logs show it's safe.

Define success metrics and a rollback plan for each stage. See [references/rollout.md](references/rollout.md).

### 7. Write the design doc
Fill in [references/design-doc-template.md](references/design-doc-template.md) and return it as markdown. Save it to a file only if the user asks. End with open questions and the decisions the team must make.
