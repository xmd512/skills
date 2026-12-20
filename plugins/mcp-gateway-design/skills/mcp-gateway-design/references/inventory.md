# Inventory: where MCP servers are configured

Read these files only. VS Code files may contain comments and trailing commas (JSONC). Never print values from `env`, `headers`, URL userinfo or query strings, or credentials in `args`. `scripts/inventory.mjs` handles all of this and ignores everything else in a file, such as the account data and history in `~/.claude.json`.

Locations were checked against the official docs on 2026-12-19. Clients change them, so re-check the linked page if a file is missing.

| Client | Scope | Path | Top-level key | Source |
| --- | --- | --- | --- | --- |
| Claude Code | project (shared, committed) | `<repo>/.mcp.json` | `mcpServers` | [Claude Code MCP docs](https://code.claude.com/docs/en/mcp) |
| Claude Code | local (per project, private) | `~/.claude.json` → `projects["<path>"].mcpServers` | `mcpServers` | same |
| Claude Code | user | `~/.claude.json` → top-level `mcpServers` | `mcpServers` | same. The page names the file; the top-level key is **unverified** but matches the local-scope shape |
| Claude Desktop | user | macOS `~/Library/Application Support/Claude/claude_desktop_config.json`; Windows `%APPDATA%\Claude\claude_desktop_config.json`; Linux `~/.config/Claude/claude_desktop_config.json` | `mcpServers` | [MCP quickstart](https://modelcontextprotocol.io/quickstart/user) |
| Cursor | project | `<repo>/.cursor/mcp.json` | `mcpServers` | [Cursor MCP docs](https://cursor.com/docs/mcp). **Unverified**: confirmed through search results only, because the page redirected during the check |
| Cursor | user | `~/.cursor/mcp.json` | `mcpServers` | same (**unverified**) |
| VS Code (editor-managed, deprecated harness) | workspace | `<repo>/.vscode/mcp.json` | `servers` (plus `inputs`) | [VS Code MCP configuration reference](https://code.visualstudio.com/docs/agents/reference/mcp-configuration) |
| VS Code | user profile | macOS `~/Library/Application Support/Code/User/mcp.json`; Windows `%APPDATA%\Code\User\mcp.json`; Linux `~/.config/Code/User/mcp.json` | `servers` (plus `inputs`) | same. **Unverified** paths: they follow VS Code's user-data folder. Non-default profiles and Insiders use other folders, so pass those paths explicitly |
| VS Code / GitHub Copilot | workspace | `<repo>/.mcp.json` | `mcpServers` | same |
| GitHub Copilot | user | `$COPILOT_HOME/mcp-config.json`, default `~/.copilot/mcp-config.json` | `mcpServers` | same |

Other clients and remote connectors that admins enable in an org's admin console won't show up in local files. Ask the admins for that list.

## Entry shapes
- **stdio**: `command`, `args`, `env` (`type: "stdio"` is optional; Claude Desktop omits it).
- **Remote**: `type` (`http`, alias `streamable-http`; `sse` is deprecated; Claude Code also accepts `ws`), `url`, `headers`.
- `${VAR}` and `${VAR:-default}` (Claude Code, Cursor) and `${input:id}` (VS Code) are references. A literal secret value is a finding: move it to a secret store or env reference and rotate it.

## Interview questions (no files, or to fill gaps)
1. Which assistants and agents are in use (IDE, desktop, CLI, CI bots, custom agents)?
2. Which systems do they reach, and through which MCP servers (first-party, vendor-hosted, community)?
3. Who uses each, in which environments, and with whose credentials?
4. Which tools can change or delete data, or send anything outside the company?
5. What's logged today, and who reviews it?
6. Which identity provider do you use, and do you already have service accounts?

## Inventory table (output)
| Server | Owner | Transport | Target | Clients and scope | Tools | Highest action class | Data sensitivity | Credential today | Findings |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
