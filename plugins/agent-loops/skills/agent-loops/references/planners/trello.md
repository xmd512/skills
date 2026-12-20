# Trello
Sources: [REST intro](https://developer.atlassian.com/cloud/trello/guides/rest-api/api-introduction/) · [Boards](https://developer.atlassian.com/cloud/trello/rest/api-group-boards/) · [Cards](https://developer.atlassian.com/cloud/trello/rest/api-group-cards/)

- **MCP:** the Atlassian Remote MCP server covers Trello (see jira.md).
- **REST:** create a Power-Up at trello.com/apps/admin, generate an API key, then click "Token" to authorize. Send `key` and `token` as parameters. The token has full account access, so keep it out of the repo and logs.
- **Verify:** `GET https://api.trello.com/1/members/me/boards`
- **Columns are lists:** `GET /1/boards/{id}/lists`. **Move:** `PUT /1/cards/{id}?idList=<listId>`
