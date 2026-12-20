# Bitbucket Cloud
Sources: [Atlassian Remote MCP](https://support.atlassian.com/atlassian-rovo-mcp-server/docs/getting-started-with-the-atlassian-remote-mcp-server/) · [API tokens](https://support.atlassian.com/bitbucket-cloud/docs/api-tokens/)

- **MCP:** the Atlassian Remote MCP server covers Bitbucket, Jira and Trello: `claude mcp add --transport http atlassian https://mcp.atlassian.com/v2/mcp`, then `/mcp`.
- **REST:** **app passwords no longer work.** Create a scoped API token (scopes fixed at creation, at most 1 year), for example `read:repository:bitbucket` plus `write:repository:bitbucket` to push. Use Basic auth with `<atlassian_email>:<token>`. Keep the token in the keychain or an env var, never in the repo.
- **Verify:** a read-only GET on the repository (`/2.0/repositories/<workspace>/<repo>`).
- **Automation:** Bitbucket Pipelines. A step in the production deployment calls the planner's API to move cards.
