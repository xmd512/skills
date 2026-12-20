# Jira
Sources: [Atlassian Remote MCP](https://support.atlassian.com/atlassian-rovo-mcp-server/docs/getting-started-with-the-atlassian-remote-mcp-server/) · [Board API](https://developer.atlassian.com/cloud/jira/software/rest/api-group-board/) · [Issues API](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/)

- **MCP (recommended):** `claude mcp add --transport http atlassian https://mcp.atlassian.com/v2/mcp`, then `/mcp` (OAuth 2.1; you choose sites at consent). v1 endpoints move to v2 on 2027-03-01.
- **Columns:** `GET /rest/agile/1.0/board/{boardId}/configuration` returns the columns and their status mappings. Map them in `.agent-loops.json`.
- **Move:** `GET /rest/api/3/issue/{key}/transitions` (`read:jira-work`), then `POST` the same path with `{"transition":{"id":"<id>"}}` (`write:jira-work`). Jira moves cards through workflow *transitions*, not by setting a column.
- **Ticket keys:** branch `PROJ-123-slug`; put `PROJ-123` in the PR title so Jira's development panel links it.

When exporting the board for `scripts/next-ticket.mjs`, set each item's `key` (e.g. `PROJ-12`) so `Depends on: PROJ-12` is honoured.
