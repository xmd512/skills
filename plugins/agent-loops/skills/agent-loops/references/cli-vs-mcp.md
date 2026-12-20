# CLI, MCP or REST?

Pick per tool and per environment. Don't pick one for everything. Researched 2026-12; tooling changes fast, so re-check the vendor docs.

## What actually matters
- **Up-front tokens no longer settle it.** Claude Code defers MCP tool definitions until they're needed (tool search, on by default). Anthropic reports about 85% fewer up-front tool tokens ([advanced tool use](https://www.anthropic.com/engineering/advanced-tool-use)). Leave tool search on, and disable idle servers in `/mcp`.
- **Output size does.** You can filter CLI output before you read it (`--json --jq`, `--limit`, `| head`). An MCP result lands in context whole: Claude Code warns at 10K tokens and caps at 25K by default ([MCP docs](https://code.claude.com/docs/en/mcp)). For bulk work, script it ([code execution with MCP](https://www.anthropic.com/engineering/code-execution-with-mcp)).
- **Headless runs need the CLI.** MCP OAuth sign-in can't complete under `claude -p` or in CI, so the runner and GitHub Actions use a CLI or REST with a scoped token from secrets.
- **No shell means MCP.** claude.ai, Desktop chat and mobile reach tools only through MCP connectors.
- **Permissions.** Bash rules are reliable for command *prefixes* (`gh issue view *`), not for constraining arguments ([permissions](https://code.claude.com/docs/en/permissions)). Scope the token instead. MCP gives per-tool allow-lists, and read-only endpoints where offered.

## Decision table
| Situation | Prefer |
| --- | --- |
| Shell, plus a mature CLI the model knows (`gh`, `glab`, `az`, `vercel`, `git`) | **CLI** |
| Lists, bulk updates, loops, anything you'll filter | **CLI** (or a script against the API) |
| No official CLI (Linear, ClickUp, monday, Asana, Jira and Bitbucket via Atlassian) | **Official remote MCP** (OAuth) |
| No shell (chat apps) | **MCP connector** |
| Exploration or triage that must stay read-only | **MCP read-only endpoint or toolset** (GitHub `/readonly`, Linear `/mcp/readonly`, Azure DevOps `X-MCP-Readonly`) |
| Headless `claude -p`, CI, scheduled runs | **CLI / REST** with a scoped token from secrets |
| Cloud session | Check what's installed. Use the built-in GitHub tools, or install `gh` in the environment's setup script |
| An endpoint neither the CLI nor MCP covers | **REST/GraphQL** via `gh api` / `glab api` (they handle auth and pagination), else `curl` |
| Stateful interaction (browser, debugger) | MCP, or a stateful CLI |

## Per tool (shell session; MCP when there's no shell)
| Tool | Default | Also |
| --- | --- | --- |
| GitHub + Projects | `gh` (+ `gh api graphql`) | GitHub MCP for no-shell or read-only triage |
| GitLab | `glab` (+ `glab api`) | GitLab MCP (check its current status: sources disagree on GA vs beta) |
| Bitbucket | Atlassian Remote MCP | REST with a scoped API token for gaps and CI |
| Azure DevOps | `az devops` / `az boards` / `az repos` | Remote MCP (needs Entra; preview status varies by page) |
| Jira | Atlassian Remote MCP | Jira REST in CI |
| Linear | Linear MCP | GraphQL via curl for bulk work and CI |
| Trello | REST (key + token) | Atlassian MCP if your site has Trello enabled |
| ClickUp, monday, Asana | Official remote MCP | REST for bulk work and CI |
| Vercel | `vercel` CLI | Vercel MCP for no-shell or read-heavy work |
| Browser QA | `@playwright/test` specs for assertions | Claude in Chrome for the user's real, signed-in browser; Playwright MCP or CLI for exploratory driving |

## Rules of thumb
1. Look for a well-known CLI before adding an MCP server.
2. Filter at the source; never pull a whole list into context.
3. For SaaS planners, prefer the vendor's official remote MCP over community servers or pasted tokens.
4. Explore read-only; switch to write access deliberately.
5. Headless and CI use a CLI with a least-privilege token. Chat without a shell uses MCP.
6. Use `gh api` / `glab api` before raw `curl`.
7. Measure your own setup if tokens matter; the trade-off has flipped before.
