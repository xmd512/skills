# Azure DevOps
Sources: [Remote MCP server](https://learn.microsoft.com/en-us/azure/devops/mcp-server/remote-mcp-server) · [MCP overview](https://learn.microsoft.com/en-us/azure/devops/mcp-server/mcp-server-overview) · [CLI](https://learn.microsoft.com/en-us/azure/devops/cli/) · [Board columns API](https://learn.microsoft.com/en-us/rest/api/azure/devops/work/columns/list)

- **Remote MCP:** `https://mcp.dev.azure.com/{org}` (Entra-backed orgs only). Claude Code first needs a custom Entra app registration (redirect `http://localhost:3118/callback`, public client flows on). Then `claude mcp add --transport http ado https://mcp.dev.azure.com/{org} --client-id <id> --callback-port 3118`. The header `X-MCP-Readonly: true` gives a read-only connection.
- **Local fallback:** `npx -y @azure-devops/mcp <org>`
- **CLI:** `az extension add --name azure-devops`, `az login`, `az devops configure --defaults organization=https://dev.azure.com/ORG project=PROJ`. Verify: `az devops project list`.
- **Board:** `GET …/_apis/work/boards/{board}/columns?api-version=7.1` returns `stateMappings`. Move a card by setting the work item's `System.State` (`az boards work-item update --id <n> --state "<state>"`).
