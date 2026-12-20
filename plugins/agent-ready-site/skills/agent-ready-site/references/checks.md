# Checks, rules and fixes

Each check: what to request, how to judge it, and the fix. `scripts/audit.mjs` implements all of them; use this file when judging pasted content by hand.

**Catch-all trap:** many SPAs and CDNs answer *any* path with `200` + `index.html`. A `/llms.txt`, `/sitemap.xml` or `.md` response whose content-type is `text/html` or whose body starts with `<!doctype html` does **not** exist. `robots.txt` is judged by its body alone: it does not exist only if the body is markup (starts with `<`), whatever the content-type says.

## 1. robots.txt allows AI crawlers (critical)
- `GET /robots.txt`. Missing (4xx) → WARN (crawlers default to allowed, but you lose the chance to name them and point to the sitemap). 5xx or unreachable → FAIL (crawlers must assume complete disallow).
- For each crawler in [crawlers.md](crawlers.md): pick the group(s) whose `User-agent` equals the token (case-insensitive); if none, use `*`. Ignore empty `Disallow:`. The longest matching `Allow`/`Disallow` for `/` wins; Allow wins ties.
- FAIL if any **critical** crawler is blocked at `/`. WARN if only non-critical ones are blocked. Disallowed paths (often fine: `/admin`, `/api`) are noted in the evidence and do not lower the status.
- Fix: delete the `Disallow: /` for those bots, or add an explicit group. A named group replaces `*` for those bots, so repeat every `*` `Disallow` in it (except `Disallow: /`), here `/admin`:
  ```
  User-agent: GPTBot
  User-agent: OAI-SearchBot
  User-agent: ClaudeBot
  User-agent: Claude-SearchBot
  User-agent: PerplexityBot
  User-agent: Google-Extended
  Allow: /
  Disallow: /admin

  User-agent: *
  Allow: /
  Disallow: /admin

  Sitemap: https://example.com/sitemap.xml
  ```

## 2. /llms.txt (critical)
- Spec: https://llmstxt.org. Plain text/markdown at the site root.
- PASS: first line is an H1 (`# Site name`) and there is at least one `[Title](url)` link. WARN: present but no H1 or no links. FAIL: missing or HTML.
- Recommended: a `>` summary and `##` sections of `- [Title](url): description` links.
- Good practice: link to the markdown twins, mention the MCP endpoint and llms-full.txt, keep it under ~10 KB.

## 3. JSON-LD entities (critical)
- Ignore anything inside HTML comments (this applies to checks 4, 5 and 7 too).
- Find every `<script type="application/ld+json">` (attribute order and quoting vary). Parse each; flatten arrays and `@graph`; `@type` may be an array. Count entities declared inline too (`WebSite.publisher`). A `Person` counts as the organization only if there is no organization type.
- FAIL: none, or any block fails to parse. WARN: no `Organization` (or subtype such as `LocalBusiness`, `ProfessionalService`; `Person` for personal sites) or no `WebSite`, or either lacks `name`/`url`. PASS otherwise.
- Fix: one `@graph` per page with stable `@id`s: `{url}/#organization`, `{url}/#website`, and a `WebPage` that references both (`isPartOf`, `about`/`publisher`). Add `Service`, `Article`, `FAQPage`, `BreadcrumbList` where the page really has that content. Never add fields you can't support (ratings, reviews, prices).

## 4. No noindex (critical)
- FAIL if the HTML page has `<meta name="robots|googlebot" content="...noindex...">` or an `X-Robots-Tag: noindex` header, unprefixed or `googlebot:` (a header aimed at another bot doesn't count; `none` counts as `noindex`). A bot prefix covers the directives after it; WARN if `noindex` follows another bot's other directives (`bingbot: noarchive, noindex`), since it may have been a separate header. Ignore markup quoted inside scripts. Check HTML pages only: markdown twins may carry `noindex` on purpose so search engines don't index duplicates.

## 5. Content readable without JavaScript (critical)
- Strip `<script>`, `<style>`, `<noscript>`, `<template>`, `<svg>` (a self-closing `<svg/>` ends at itself) and tags from the raw HTML. PASS ≥ 50 words; WARN 10–49; FAIL < 10 (in Chinese, Japanese and Thai, count about two characters as a word) (an empty SPA shell). Also note the `<h1>` count (exactly one is best).
- Fix: server-render or statically generate copy. Client components only for interaction, and their initial HTML must contain the meaningful text.

## 6. /llms-full.txt
- The llms.txt index followed by the markdown of every page, so an agent can load the whole site in one request. PASS if served as text; FAIL if missing.

## 7. Markdown twins
- Twin URL: the page's `<link rel="alternate" type="text/markdown" href>` if present; else `/index.md` for `/`, else `<path>.md`.
- Also request the page with `Accept: text/markdown` **alone** (servers that also see `text/html` correctly serve HTML).
- PASS: both return `200` with `content-type: text/markdown`. WARN: one of them. FAIL: neither.
- Fix: one renderer per page kind, from the content source; a rewrite for `.md` and the Accept header; `Vary: Accept`.

## 8. sitemap.xml with lastmod
- Use the `Sitemap:` line in robots.txt, else `/sitemap.xml`. Relative values (the line, or a child `<loc>`) resolve against the file that names them. A `<sitemapindex>` → follow its first child (`<loc>` may be wrapped in CDATA; the child may be gzipped).
- PASS: every `<url>` has `<lastmod>`. WARN: some do. FAIL: missing, HTML, or no `<url>`.
- `lastmod` should change only when the content does (drive it from a content "updated" date, not the build time).

## 9. MCP endpoint (optional)
- `POST /mcp` with `content-type: application/json` and `accept: application/json, text/event-stream`, body `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"audit","version":"0"}}}`. Carry any `mcp-session-id` header, send `notifications/initialized`, then `tools/list`. Responses may be JSON or SSE (`data: {...}` lines).
- No JSON-RPC answer (404/405/HTML) → SKIP, not scored. initialize error (at any HTTP status) → FAIL. initialize OK but tools/list fails, or a tool lacks `readOnlyHint: true` or has `destructiveHint: true` → WARN, naming them. PASS: list the tool names (with a `nextCursor`, say "at least N").
- Every tool on a public endpoint should be read-only (`readOnlyHint: true`, `destructiveHint: false`).

## Auditing a local or preview server
Absolute URLs the site names (sitemap, child `<loc>`, markdown alternate) are fetched from the audited origin when their host is the page's `<link rel="canonical">` host, or whenever the audited server is local.

## Scoring
Critical weight 2, others 1. PASS = 1×, WARN = 0.5×, FAIL = 0, SKIP/NOT CHECKED excluded from both sides. `Score: earned/possible (percent)`. Agent-ready = no critical FAIL.
