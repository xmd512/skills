# agent-ready-site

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
claude plugin install agent-ready-site@xavier-engineering
```

## Use
- "Is https://example.com ready for AI agents?" runs the audit and returns a scored checklist.
- "Why doesn't our site show up in ChatGPT? Here's our robots.txt: ..." audits what you paste, without network access.
- "Make this Next.js app agent-ready" or "add llms.txt to my site" proposes the acceptance tests and the building blocks, then asks before editing.
- Standalone script (Node 22+, no dependencies):
  ```bash
  node skills/agent-ready-site/scripts/audit.mjs https://example.com          # human-readable checklist
  node skills/agent-ready-site/scripts/audit.mjs https://example.com --json   # for CI; exit 1 if a critical check fails
  ```

## Example run

```text
$ node skills/agent-ready-site/scripts/audit.mjs https://xavier.engineering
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

## What's inside
- `skills/agent-ready-site/SKILL.md`: the two modes, the check table and the guard rails
- `references/checks.md`: the rule, scoring and fix for each check
- `references/crawlers.md`: AI crawler tokens with vendor sources, and the training vs answers split
- `references/nextjs.md`: the App Router recipe with acceptance tests; `references/other-frameworks.md`: the same blocks for other stacks
- `scripts/audit.mjs`: the deterministic audit, unit-tested in `scripts/test/`
- `evals/`: `claude plugin eval` cases

MIT · Built by [xavier.engineering](https://xavier.engineering)
