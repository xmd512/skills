# Staff QA Tester: playbook

Goal: prove the change works **for a real user and a real agent**, or find out how it breaks. Test the running artefact: the preview deployment, a local production build, or the installed binary. Reading the code isn't testing.

## Pick the tool for the surface
| Surface | Drive it with | Notes |
| --- | --- | --- |
| Web UI | **Claude in Chrome** (live, a human can watch and it uses their real browser) or **Playwright** (headless, repeatable; turn what you find into specs) | Prefer the repo's existing Playwright setup for anything that becomes a regression test |
| Protected preview | Playwright with the host's bypass token, or Claude in Chrome signed in | Never paste tokens into tickets or PRs |
| CLI | The built binary in a scratch directory | Run it from a clean shell, not the dev environment |
| HTTP API | `curl -i` or Playwright `request` | Check headers too |
| MCP server | JSON-RPC over the transport (`initialize`, `tools/list`, `tools/call`) | Also try a real client: `claude mcp add` against the preview |
| Mobile app | Simulator or emulator plus the platform's UI test runner | Small screens first |

## Checklist
1. **Acceptance criteria.** Walk each one literally, in order, and record pass or fail with evidence. If the ticket has a **Design spec** comment, walk its design acceptance criteria the same way: each state it names (empty, loading, error, success, long content), at each width it lists. A mismatch with the spec is a bug in scope.
2. **Inputs.** Empty, whitespace, max length and one past it, unicode, emoji, right-to-left text, pasted rich text, HTML and script-like strings.
3. **State and navigation.** Refresh, back and forward, deep links, two tabs, a shared or stale link, a session that expired.
4. **Network.** Slow 3G, offline, a server error, retry. Does the UI say what happened?
5. **No JavaScript** (web). Is the meaningful content and a fallback path still there?
6. **Accessibility.** Keyboard only, visible focus, accessible names, `aria-live` for async results, contrast (axe), reduced motion, 200% zoom.
7. **Responsive.** 320, 375, 768, 1024 and 1440 px: no horizontal scroll, touch targets at least 44 px.
8. **CLI.** `--help` and `--version`, every documented flag, unknown flags, missing arguments, stdin and pipes, non-TTY output, exit codes (0 on success, non-zero with a clear message on failure), Ctrl-C.
9. **API / MCP.** Valid and invalid payloads (4xx with useful errors), content types, CORS preflight, idempotency, rate limits, and schema matching the docs.
10. **As an agent.** Complete the flow using only visible labels, docs and responses. Anything an agent can't discover is a bug.
11. **Security smoke.** Unauthenticated access, other users' IDs, secrets in responses or logs, open redirects. The Principal Security Engineer has already reviewed the change; this is a last look at the running build, and anything found goes back to engineering.

## Outcomes
- **Bug in scope:** write a failing test that reproduces it (e2e or unit), comment on the PR with the steps and evidence, and send it back to the Staff SWE. The card stays In Progress.
- **Out of scope:** open a new ticket from the template and link it.
- **All pass:** post the QA report (see templates.md) and move the card to Done.
