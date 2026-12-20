# ClickUp
Sources: [ClickUp MCP](https://developer.clickup.com/docs/connect-an-ai-assistant-to-clickups-mcp-server) · [Get list](https://developer.clickup.com/reference/getlist) · [Update task](https://developer.clickup.com/reference/updatetask)

- **MCP (recommended):** `claude mcp add --transport http clickup https://mcp.clickup.com/mcp`, then `/mcp`. OAuth only; personal API keys aren't accepted.
- **REST fallback:** a personal token in `Authorization: pk_…` (no Bearer).
- **Statuses:** `GET /api/v2/list/{list_id}` returns `statuses[].status`. **Move:** `PUT /api/v2/task/{task_id}` with `{"status": "in progress"}`
