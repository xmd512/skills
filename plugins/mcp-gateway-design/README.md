# mcp-gateway-design

A skill that helps a team plan an **MCP gateway**: a single, governed entry point through which AI assistants and agents reach company tools over the Model Context Protocol. It writes the plan as a markdown design doc the team can review.

## What it does
1. **Inventories** the MCP servers in use, from Claude Code, Claude Desktop, Cursor, VS Code and Copilot config files, or by interviewing the team. Secret values are never shown, only their keys.
2. **Classifies** every tool as read, write, destructive or external-send, and records data sensitivity.
3. Builds a **least-privilege auth matrix**: who (people, roles, agents) can call which tool, with which credentials, in which environment.
4. Specifies the **gateway controls**:
   - allow-lists and per-tool policies
   - human approval for destructive and external-send tools
   - rate limits and secrets handling
   - OAuth 2.1 per the MCP authorization spec
   - audit logging (what to log and what never to log) and monitoring
5. Lays out **build vs. buy** criteria neutrally, and a **read-only-first rollout** with success metrics.

It is read-only. It never calls MCP tools, edits configs or sends data.

## Install
```sh
claude plugin marketplace add xmd512/skills
claude plugin install mcp-gateway-design@xavier-engineering
```

## Usage
Ask in plain language, for example:
- "Design an MCP gateway for our 40 engineers using GitHub, Jira and our internal Postgres."
- "Inventory the MCP servers configured in this repo and on my machine, and flag the risky ones."
- "Write an MCP access policy: who can use which tools?"

Run the inventory script on its own (Node 22+, no dependencies). It looks for project configs in the current directory, so from another project use the script's full path. The commands below are relative to this plugin's folder:
```sh
node skills/mcp-gateway-design/scripts/inventory.mjs            # known locations under cwd and home
node skills/mcp-gateway-design/scripts/inventory.mjs path/to/.mcp.json --json
```
Exit codes: `0` ok, `1` unreadable or invalid file, `2` usage error.

## Example run
Against the fixture [`skills/mcp-gateway-design/scripts/test/fixtures/team.mcp.json`](skills/mcp-gateway-design/scripts/test/fixtures/team.mcp.json), which holds fake credentials:

```text
$ node skills/mcp-gateway-design/scripts/inventory.mjs skills/mcp-gateway-design/scripts/test/fixtures/team.mcp.json
Scanned: skills/mcp-gateway-design/scripts/test/fixtures/team.mcp.json

NAME           TRANSPORT  TARGET                                                                      SCOPE  SECRETS (keys only)
github         http       api.githubcopilot.com                                                       file   headers: Authorization
jira           http       mcp.example-jira.test                                                       file   headers: Authorization
warehouse      stdio      npx -y @example/postgres-mcp postgresql://<redacted>@db.internal:5432/prod  file   -
slack          stdio      npx -y @example/slack-mcp                                                   file   env: SLACK_BOT_TOKEN, SLACK_TEAM_ID
legacy-search  sse        search.example.test                                                         file   -

Findings:
- github (skills/mcp-gateway-design/scripts/test/fixtures/team.mcp.json): possible literal secret in headers.Authorization. If it is one, move it to a secret store or an env-var reference and rotate it.
- warehouse (skills/mcp-gateway-design/scripts/test/fixtures/team.mcp.json): possible literal secret in args[2]. If it is one, move it to a secret store or an env-var reference and rotate it.
- legacy-search (skills/mcp-gateway-design/scripts/test/fixtures/team.mcp.json): possible literal secret in url. If it is one, move it to a secret store or an env-var reference and rotate it.
- legacy-search (skills/mcp-gateway-design/scripts/test/fixtures/team.mcp.json): sse transport is deprecated; prefer http.
```

The token in the GitHub header, the database password in the DSN and the API key in the SSE URL are all redacted. `${JIRA_TOKEN}`-style references aren't flagged.

Redaction is fail-closed: an argument, URL part or env value that isn't recognisably harmless is hidden and reported as a *possible* secret, so expect to dismiss some false alarms. It is not a secret scanner: a password that looks like an ordinary word, passed with no flag or name around it, or after a tool-specific short flag, can't be told apart from a subcommand (`redis-cli -a` is recognised; other tools' flags of this kind aren't). The skill then classifies each server and works through the auth matrix, controls and rollout, and returns a doc based on [`references/design-doc-template.md`](skills/mcp-gateway-design/references/design-doc-template.md).

## Tests and evals
```sh
node --test skills/mcp-gateway-design/scripts/test/*.test.mjs
claude plugin eval plugins/mcp-gateway-design
```
The evals check three things:
- an inventory that classifies risk and never echoes planted secrets
- a full design for a 40-engineer team
- pushback on "give everyone full access"

---
Built by [xavier.engineering](https://xavier.engineering).
