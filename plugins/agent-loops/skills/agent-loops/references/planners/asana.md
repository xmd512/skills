# Asana
Sources: [MCP v2 clients](https://developers.asana.com/docs/connecting-mcp-clients-to-asanas-v2-server) · [Using the MCP server](https://developers.asana.com/docs/using-asanas-mcp-server) · [Add task to section](https://developers.asana.com/reference/addtaskforsection)

- **MCP v2:** first create an MCP app at app.asana.com/0/my-apps (redirect `http://localhost:8080/callback`). Then `claude mcp add --transport http --client-id <id> --client-secret --callback-port 8080 asana https://mcp.asana.com/v2/mcp`, which prompts for the secret and stores it in the keychain. The old `/sse` endpoint is gone.
- MCP tokens are workspace-scoped, expire after an hour, and **don't work with the REST API**. Use a separate PAT for scripts.
- **Columns are sections.** **Move:** `POST /sections/{section_gid}/addTask` with `{"data": {"task": "<gid>"}}` (`tasks:write`)
