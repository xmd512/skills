# GitHub (code host) + GitHub Projects (planner)
Sources: [gh project manual](https://cli.github.com/manual/gh_project) · [Projects API](https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/using-the-api-to-manage-projects) · [GitHub MCP server](https://docs.github.com/en/copilot/how-tos/provide-context/use-mcp/set-up-the-github-mcp-server)

## Connect
- **CLI (default):** `gh auth login`, then `gh auth refresh -s project` (or `read:project` for read-only).
- **MCP (no shell, e.g. Claude web or desktop):** `https://api.githubcopilot.com/mcp/`. GitHub's install guide for Claude Code uses a PAT header: `claude mcp add --transport http github https://api.githubcopilot.com/mcp -H "Authorization: Bearer $GITHUB_PAT"` (newer Claude Code: `claude mcp add-json`). Prefer read-only toolsets where offered.
- **Verify (read-only):** `gh auth status` shows the account and the scopes.

## Board
- Columns: `gh project field-list <n> --owner <o> --format json` (Status options and their IDs)
- Items: `gh project item-list <n> --owner <o> --format json --limit 5000` (feeds `next-ticket.mjs`)
- Move a card: `gh project item-add <n> --owner <o> --url <issue> --format json --jq .id` (idempotent; returns the item ID), then `gh project item-edit --project-id <PVT_…> --id <item> --field-id <status field> --single-select-option-id <option>`
- GraphQL: `updateProjectV2ItemFieldValue` with `value: { singleSelectOptionId }`

## PRs, labels, assignees
`gh pr create --assignee @me --label <existing> --project "<title>" --body-file pr.md` · existing labels: `gh label list` · review comments: `gh api repos/<o>/<r>/pulls/<n>/comments`

## Automation
Copy [templates/github-actions/](../templates/github-actions/). The Projects token (`PROJECT_TOKEN`) must be a PAT: the default `GITHUB_TOKEN` can't edit user-owned Projects.
