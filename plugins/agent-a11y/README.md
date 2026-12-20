# agent-a11y

Audits a website for AI agents and answer engines (ChatGPT, Claude, Perplexity, Google AI) and, in a repo you own, adds what's missing. Every finding comes with evidence: the URL that was checked and what was found there.

**Checks** (5 critical, 3 recommended, 1 optional):
- robots.txt doesn't block AI crawlers (GPTBot, OAI-SearchBot, ClaudeBot, Claude-SearchBot, PerplexityBot, Google-Extended are critical; a sourced list of others lives in `references/crawlers.md`)
- `/llms.txt` and `/llms-full.txt`
- Markdown twins: `<page>.md` and `Accept: text/markdown`
- JSON-LD entities (Organization or Person, plus WebSite) that parse and have the required fields
- No `noindex`, and content readable without JavaScript
- `sitemap.xml` with `lastmod`
- An optional read-only MCP endpoint (`initialize` + `tools/list`)

**Fix mode** (Next.js App Router first, with notes for other frameworks): one content source generates llms.txt, markdown twins (a proxy rewrite plus a `/md` route), a JSON-LD `@graph`, robots rules that welcome AI crawlers, a sitemap with lastmod and an optional read-only MCP route. Acceptance tests come first. It asks before editing, never blocks crawlers and never invents copy.

## Install
```bash
claude plugin marketplace add xmd512/skills
claude plugin install agent-a11y@xavier-engineering
```

## Use
- "Is https://example.com ready for AI agents?" runs the audit and returns a scored checklist.
- "Why doesn't our site show up in ChatGPT? Here's our robots.txt: ..." audits what you paste, without network access.
- "Make this Next.js app agent-ready" or "add llms.txt to my site" proposes the acceptance tests and the building blocks, then asks before editing.
- Standalone script (Node 22+, no dependencies):
  ```bash
  node skills/agent-a11y/scripts/audit.mjs https://example.com          # human-readable checklist
  node skills/agent-a11y/scripts/audit.mjs https://example.com --json   # for CI; exit 1 if a critical check fails
  ```

## Example run

```text
$ node skills/agent-a11y/scripts/audit.mjs https://xavier.engineering
Agent-readiness audit: https://xavier.engineering/

[PASS] robots.txt allows AI crawlers (critical)
       https://xavier.engineering/robots.txt
       all 23 AI crawlers allowed at / (18 named explicitly); Sitemap: https://xavier.engineering/sitemap.xml
[PASS] /llms.txt (critical)
       https://xavier.engineering/llms.txt
       H1 "xavier.engineering", 16 links, 4132 bytes
[PASS] /llms-full.txt
       https://xavier.engineering/llms-full.txt
       35750 bytes of text
[PASS] Markdown twins (.md URL and Accept: text/markdown)
       https://xavier.engineering/index.md
       https://xavier.engineering/index.md: markdown; Accept: text/markdown on the page: markdown
[PASS] JSON-LD entities (critical)
       https://xavier.engineering/
       7 node(s): WebSite, Organization, ProfessionalService, WebPage, Service
[PASS] No noindex on the page (critical)
       https://xavier.engineering/
       No noindex meta tag or X-Robots-Tag header
[PASS] Content readable without JavaScript (critical)
       https://xavier.engineering/
       482 words of text and 1 <h1> in the raw HTML
[PASS] sitemap.xml with lastmod
       https://xavier.engineering/sitemap.xml
       16 URLs, 16 with <lastmod>
[PASS] MCP endpoint (optional, read-only)
       https://xavier.engineering/mcp
       xavier.engineering 1.0.0; 6 tools: list_services, get_service, list_case_studies, get_case_study, get_firm_profile, draft_intro

Score: 14/14 (100%) · critical: all pass
```

## Example chat output

An illustrative run, written by hand to show the format. The site and the results are made up; this is not output from a real audit. In a terminal the fenced parts are monospace and the rest is ordinary text. Ask for "plain" or "quiet" output to drop the card, Usher, the progress lines and the emoji.

> Is https://example.com ready for AI agents?

🚪 **agent-a11y**

```text
╭────────────────────────────────────────────────────────────╮
│ agent-a11y                           Usher, Front of house │
│ target  https://example.com/                               │
│ mode    audit, read-only: GET requests only                │
│ note    every finding carries its URL and its evidence     │
╰────────────────────────────────────────────────────────────╯

   _*_       ╭───────────────────────────────────╮
 ( o o )     │ As an agent sees it: example.com. │
 (  w  )_|>  ╰───────────────────────────────────╯
  |   |
  "   "
```

`[□□□□□□□□□] 0/9  Running all nine checks at once on https://example.com/`

```text
[PASS] robots.txt allows AI crawlers (critical)
       https://example.com/robots.txt
       no AI crawler is blocked at /
[FAIL] /llms.txt (critical)
       https://example.com/llms.txt
       200 with content-type text/html: the site's catch-all page
       Fix: serve a text file with an H1, a summary and links
[WARN] JSON-LD entities (critical)
       https://example.com/
       1 node: Organization; no WebSite
       Fix: add a WebSite node with name and url to the @graph
       (six more checks follow in the same shape)
```

```text
   _*_       ╭────────────────────────────────────────╮
 ( O O )     │ /llms.txt answers with HTML, not text. │
 (  w  )_|>  ╰────────────────────────────────────────╯
  |   |
  "   "
```

```text
#  Check                                  Critical  Status
────────────────────────────────────────────────────────────────
1  robots.txt allows AI crawlers          yes       PASS
2  /llms.txt                              yes       FAIL
3  JSON-LD entities                       yes       WARN
4  No noindex on the page                 yes       PASS
5  Content readable without JavaScript    yes       PASS
6  /llms-full.txt                         no        FAIL
7  Markdown twins                         no        FAIL
8  sitemap.xml with lastmod               no        WARN
9  MCP endpoint (read-only)               optional  skipped
────────────────────────────────────────────────────────────────
Score: 7.5/13 (58%) · critical: 1 failing
[█████░░░░░]
```

```text
   _*_       ╭──────────────────────────────────────╮
 ( O O )     │ 1 critical check fails. Start there. │
 (  w  )_|>  │ This way, please.                    │
  |   |      ╰──────────────────────────────────────╯
  "   "
```

Top three fixes
1. Serve `/llms.txt` as text with an H1, a summary and links.
2. Add a WebSite node to the JSON-LD `@graph`.
3. Add markdown twins: `<page>.md` and `Accept: text/markdown`.

agent-a11y on https://example.com/: 3 pass, 2 warn, 3 fail, 0 not checked; score 7.5/13 (58%); 1 critical failing. The MCP check was skipped: no endpoint.

```text
╭────────────────────────────────────────────────────────────╮
│ agent-a11y                                      2026-12-20 │
│ target  https://example.com/                               │
│ checks  3 pass · 2 warn · 3 fail · 0 not checked           │
│ score   7.5/13 (58%)                                       │
│         critical: 1 failing                                │
│ top     serve /llms.txt as text, not the catch-all page    │
│ agent-readiness audit · checked by Usher                   │
╰────────────────────────────────────────────────────────────╯
```

## What's inside
- `skills/agent-a11y/SKILL.md`: the two modes, the check table and the guard rails
- `references/checks.md`: the rule, scoring and fix for each check
- `references/crawlers.md`: AI crawler tokens with vendor sources, and the training vs answers split
- `references/nextjs.md`: the App Router recipe with acceptance tests; `references/other-frameworks.md`: the same blocks for other stacks
- `scripts/audit.mjs`: the deterministic audit, unit-tested in `scripts/test/`
- `evals/`: `claude plugin eval` cases

MIT · Built by [xavier.engineering](https://xavier.engineering)
