# Other frameworks

The building blocks are the same everywhere; only the wiring changes. Keep one content source and generate every output from it.

| Block | Static site generators (Astro, Eleventy, Hugo, Jekyll) | Server frameworks (Remix/React Router, SvelteKit, Nuxt, Rails, Django, Laravel) |
|---|---|---|
| robots.txt | static file in `public/` naming the AI crawlers (keep the `*` group's `Disallow` lines in their group) | static file or a route |
| sitemap | the framework's sitemap plugin; set `lastmod` from content dates | sitemap route from the content source |
| JSON-LD | a layout partial that renders `<script type="application/ld+json">` from page data | same, in the base template |
| llms.txt / llms-full.txt | a build-time endpoint or generated file (Astro endpoint `src/pages/llms.txt.ts`, Eleventy template with `permalink: /llms.txt`, Hugo output format) | a GET route returning `text/plain` |
| Markdown twins | emit `<page>.md` at build time next to each `index.html`; the host can't do `Accept` negotiation, so add a `<link rel="alternate" type="text/markdown">` instead | a `.md` route plus middleware that rewrites `Accept: text/markdown` requests; set `Vary: Accept` |
| MCP (optional) | host a separate serverless function | a POST route using the official MCP SDK for the language, read-only tools only |

CDNs and static hosts: add a `Content-Type: text/markdown; charset=utf-8` header rule for `*.md`, and make sure a catch-all SPA fallback does not answer `/llms.txt` or `.md` with `index.html`.

WordPress: check that the SEO plugin's robots.txt doesn't block AI bots (some "AI blocker" settings do), and that it emits Organization + WebSite JSON-LD. llms.txt can be a static file at the web root.
