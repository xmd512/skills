# Monday.com
Sources: [monday MCP](https://developer.monday.com/api-reference/docs/mondaycom-mcp) · [Integrate](https://developer.monday.com/api-reference/docs/integrate-with-monday-mcp) · [Columns](https://developer.monday.com/api-reference/reference/columns)

- **MCP:** hosted at `https://mcp.monday.com/mcp` (Streamable HTTP, OAuth or a personal API token). monday's docs don't give a Claude Code command. The usual form is `claude mcp add --transport http monday https://mcp.monday.com/mcp`, then `/mcp`. MCP calls count against the daily API limit.
- **Columns:** `boards(ids: [ID]) { columns(types: [status]) { id title settings } }` (the labels are in `settings`)
- **Move:** `change_simple_column_value(board_id: …, item_id: …, column_id: "status", value: "Done")`
