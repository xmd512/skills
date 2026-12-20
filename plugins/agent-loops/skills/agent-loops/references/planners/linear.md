# Linear
Sources: [Linear MCP](https://linear.app/docs/mcp) · [API](https://linear.app/docs/api-and-webhooks) · [GraphQL](https://linear.app/developers/graphql)

- **MCP (recommended):** `claude mcp add --transport http linear-server https://mcp.linear.app/mcp`, then `/mcp`. For a read-only connection (TPM sweeps, dry runs): `https://mcp.linear.app/mcp/readonly`.
- **API:** `https://api.linear.app/graphql` with a personal key in `Authorization: <KEY>` (no "Bearer"). Verify with `query { viewer { id name } }`.
- **Columns:** `workflowStates { nodes { id name type } }` (per team)
- **Move:** `issueUpdate(id: "ABC-1", input: { stateId: "…" })`
- **Links:** put `ABC-1` in the branch name; Linear links PRs automatically.

When exporting the board for `scripts/next-ticket.mjs`, set each item's `key` (e.g. `PROJ-12`) so `Depends on: PROJ-12` is honoured.
