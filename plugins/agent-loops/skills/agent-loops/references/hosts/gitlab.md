# GitLab
Sources: [GitLab MCP server](https://docs.gitlab.com/user/gitlab_duo/model_context_protocol/mcp_server/) · [glab auth login](https://docs.gitlab.com/cli/auth/login/) · [Boards API](https://docs.gitlab.com/api/boards/) · [Issues API](https://docs.gitlab.com/api/issues/)

- **CLI:** `glab auth login` (`--web` for OAuth, `--device` for headless on 17.9+, `--hostname` for self-managed). Verify: `glab auth status`.
- **MCP:** `claude mcp add -s user --transport http GitLab https://gitlab.com/api/v4/mcp` (or `https://<host>/api/v4/mcp`), then `/mcp` to approve in the browser. GA since 19.5. Auth is OAuth with the `mcp` scope or a fine-grained PAT; legacy PATs are rejected.
- **Board:** `GET /projects/:id/boards/:board_id/lists`. Lists are label-based (or status-based). Move an issue with `PUT /projects/:id/issues/:iid` and `add_labels` / `remove_labels`.
- **MRs:** `glab mr create --assignee @me --label <existing> --fill`
- **Automation:** GitLab CI has no deployment_status webhook like GitHub's. Add a job in the production deploy stage that calls the Issues API.
