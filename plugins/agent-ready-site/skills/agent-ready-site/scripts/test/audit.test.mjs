import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import {
  get,
  CRITICAL_CRAWLERS,
  OTHER_CRAWLERS,
  audit,
  checkJsonLd,
  checkLlmsFull,
  checkLlmsTxt,
  checkMarkdownTwin,
  checkMcp,
  checkNoindex,
  checkRobots,
  checkSitemap,
  checkVisibleText,
  crawlerAccess,
  extractJsonLd,
  markdownTwinUrl,
  parseArgs,
  parseRobots,
  parseRpc,
  report,
  score,
} from "../audit.mjs";

const res = (body, { status = 200, type = "text/plain", headers = {} } = {}) => ({
  status,
  headers: { "content-type": type, ...headers },
  body,
});
const SPA = res("<!doctype html><html><body><div id=root></div></body></html>", { type: "text/html" });

// robots.txt -----------------------------------------------------------------

test("parses groups: consecutive User-agent lines share rules; Sitemap lines are collected", () => {
  const r = parseRobots("User-Agent: GPTBot\nuser-agent: ClaudeBot\nDisallow: /\n\nUser-agent: *\nAllow: /\nSitemap: https://e.com/s.xml # main\n");
  assert.equal(r.groups.length, 2);
  assert.deepEqual(r.groups[0].agents, ["gptbot", "claudebot"]);
  assert.deepEqual(r.groups[0].rules, [{ allow: false, path: "/" }]);
  assert.deepEqual(r.sitemaps, ["https://e.com/s.xml"]);
});

test("a named group overrides *, empty Disallow allows, longest match wins", () => {
  const r = parseRobots("User-agent: *\nDisallow: /\n\nUser-agent: GPTBot\nDisallow:\n\nUser-agent: ClaudeBot\nDisallow: /\nAllow: /\n");
  assert.equal(crawlerAccess(r, "GPTBot"), "allowed");
  assert.equal(crawlerAccess(r, "PerplexityBot"), "blocked");
  assert.equal(crawlerAccess(r, "ClaudeBot"), "allowed"); // equal length: Allow wins (RFC 9309)
});

test("a partial-path disallow is 'partial', not blocked", () => {
  const r = parseRobots("User-agent: *\nDisallow: /admin\n");
  assert.equal(crawlerAccess(r, "GPTBot"), "partial");
});

test("robots check fails when a critical AI crawler is blocked and names the fix", () => {
  const c = checkRobots(res("User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nDisallow: /\n\nUser-agent: ClaudeBot\nUser-agent: CCBot\nDisallow: /\n"));
  assert.equal(c.status, "fail");
  assert.equal(c.critical, true);
  assert.match(c.evidence, /GPTBot/);
  assert.match(c.evidence, /ClaudeBot/);
  assert.match(c.fix, /Allow: \//);
});

test("robots check warns when only non-critical crawlers are blocked", () => {
  const c = checkRobots(res("User-agent: CCBot\nDisallow: /\n\nUser-agent: *\nAllow: /\n"));
  assert.equal(c.status, "warn");
  assert.match(c.evidence, /CCBot/);
});

test("robots check passes when everything is allowed; missing robots.txt is a warn, not a fail", () => {
  assert.equal(checkRobots(res("User-agent: *\nAllow: /\n")).status, "pass");
  assert.equal(checkRobots(res("Not found", { status: 404 })).status, "warn");
  assert.equal(checkRobots(SPA).status, "warn");
});

test("the critical crawler set includes the main training and search bots", () => {
  for (const bot of ["GPTBot", "OAI-SearchBot", "ClaudeBot", "Claude-SearchBot", "PerplexityBot", "Google-Extended"]) assert.ok(CRITICAL_CRAWLERS.includes(bot), bot);
});

// llms.txt ---------------------------------------------------------------------

test("llms.txt passes with an H1 and links; SPA fallback HTML fails", () => {
  const ok = checkLlmsTxt(res("# Example\n> Summary\n\n## Docs\n- [A](https://e.com/a.md): a\n- [B](https://e.com/b.md)\n"));
  assert.equal(ok.status, "pass");
  assert.match(ok.evidence, /2 links/);
  assert.equal(checkLlmsTxt(SPA).status, "fail");
  assert.equal(checkLlmsTxt(res("nope", { status: 404 })).status, "fail");
  assert.equal(checkLlmsTxt(res("just text, no title")).status, "warn");
});

test("llms-full.txt passes when present as text and is never critical", () => {
  assert.equal(checkLlmsFull(res("# Example\n\nlots of text")).status, "pass");
  const missing = checkLlmsFull(res("", { status: 404 }));
  assert.equal(missing.status, "fail");
  assert.equal(missing.critical, false);
});

// markdown twins -----------------------------------------------------------------

test("markdown twin URL prefers <link rel=alternate type=text/markdown>, else /index.md or <path>.md", () => {
  assert.equal(markdownTwinUrl("https://e.com/", '<link href="/home.md" type="text/markdown" rel="alternate">'), "https://e.com/home.md");
  assert.equal(markdownTwinUrl("https://e.com/", "<html></html>"), "https://e.com/index.md");
  assert.equal(markdownTwinUrl("https://e.com/pricing/", ""), "https://e.com/pricing.md");
});

test("markdown twin passes with both .md and Accept; warns with one; fails on HTML fallbacks", () => {
  const md = res("# Pricing\n\nText", { type: "text/markdown; charset=utf-8" });
  assert.equal(checkMarkdownTwin(md, md, "https://e.com/index.md").status, "pass");
  assert.equal(checkMarkdownTwin(md, SPA, "https://e.com/index.md").status, "warn");
  assert.equal(checkMarkdownTwin(SPA, SPA, "https://e.com/index.md").status, "fail");
});

// JSON-LD ------------------------------------------------------------------------

const ld = (obj, attrs = 'type="application/ld+json"') => `<script ${attrs}>${JSON.stringify(obj)}</script>`;

test("extracts JSON-LD regardless of attribute order and reports invalid JSON", () => {
  const { nodes, errors } = extractJsonLd(`${ld({ "@type": "WebSite", name: "E", url: "https://e.com" }, "id='x' type='application/ld+json'")}<script type="application/ld+json">{bad</script>`);
  assert.equal(nodes.length, 1);
  assert.equal(errors.length, 1);
});

test("JSON-LD passes with Organization (or a subtype, array @type, inside @graph) and WebSite with required fields", () => {
  const html = ld({ "@context": "https://schema.org", "@graph": [{ "@type": ["Organization", "ProfessionalService"], name: "E", url: "https://e.com" }, { "@type": "WebSite", name: "E", url: "https://e.com" }] });
  const c = checkJsonLd(html);
  assert.equal(c.status, "pass");
  assert.match(c.evidence, /Organization/);
});

test("JSON-LD fails when absent or unparsable; warns on missing entity fields", () => {
  assert.equal(checkJsonLd("<html><body>hi</body></html>").status, "fail");
  assert.equal(checkJsonLd('<script type="application/ld+json">{oops</script>').status, "fail");
  const c = checkJsonLd(ld({ "@type": "Organization", name: "E" }));
  assert.equal(c.status, "warn");
  assert.match(c.evidence, /url/);
});

// noindex / visible text ------------------------------------------------------------

test("noindex in meta robots or X-Robots-Tag fails; otherwise passes", () => {
  assert.equal(checkNoindex(res('<meta name="robots" content="noindex, follow">', { type: "text/html" })).status, "fail");
  assert.equal(checkNoindex(res("<p>x</p>", { type: "text/html", headers: { "x-robots-tag": "noindex" } })).status, "fail");
  assert.equal(checkNoindex(res('<meta name="robots" content="index, follow">', { type: "text/html" })).status, "pass");
});

test("content must be readable without JavaScript: an empty SPA shell fails", () => {
  const words = Array.from({ length: 80 }, (_, i) => `word${i}`).join(" ");
  assert.equal(checkVisibleText(`<html><head><script>var x = "${words}"</script></head><body><h1>Title</h1><p>${words}</p></body></html>`).status, "pass");
  assert.equal(checkVisibleText(`<html><body><div id="root"></div><script>${words}</script></body></html>`).status, "fail");
});

// sitemap -------------------------------------------------------------------------

test("sitemap passes when every url has lastmod; warns when some lack it; fails when missing", () => {
  const xml = (n, lm) => `<urlset>${Array.from({ length: n }, (_, i) => `<url><loc>https://e.com/${i}</loc>${i < lm ? "<lastmod>2026-01-01</lastmod>" : ""}</url>`).join("")}</urlset>`;
  assert.equal(checkSitemap(res(xml(3, 3), { type: "application/xml" }), "https://e.com/sitemap.xml").status, "pass");
  assert.equal(checkSitemap(res(xml(3, 1), { type: "application/xml" }), "https://e.com/sitemap.xml").status, "warn");
  assert.equal(checkSitemap(res("", { status: 404 }), "https://e.com/sitemap.xml").status, "fail");
  assert.equal(checkSitemap(SPA, "https://e.com/sitemap.xml").status, "fail");
});

// MCP -------------------------------------------------------------------------------

test("parses JSON and SSE JSON-RPC bodies", () => {
  assert.deepEqual(parseRpc('{"jsonrpc":"2.0","id":1,"result":{"ok":true}}').result, { ok: true });
  assert.deepEqual(parseRpc('event: message\ndata: {"jsonrpc":"2.0","id":2,"result":{"tools":[]}}\n\n').result, { tools: [] });
  assert.equal(parseRpc("<html>"), null);
});

test("MCP is optional: 404 is skipped; a working server passes with tool names", () => {
  assert.equal(checkMcp(res("", { status: 404 }), null).status, "skip");
  const init = res('{"jsonrpc":"2.0","id":1,"result":{"serverInfo":{"name":"e","version":"1"},"protocolVersion":"2025-06-18"}}', { type: "application/json" });
  const tools = res('data: {"jsonrpc":"2.0","id":2,"result":{"tools":[{"name":"list_services","annotations":{"readOnlyHint":true}},{"name":"get_service","annotations":{"readOnlyHint":true}}]}}\n\n', { type: "text/event-stream" });
  const c = checkMcp(init, tools);
  assert.equal(c.status, "pass");
  assert.match(c.evidence, /list_services/);
  assert.equal(c.critical, false);
  assert.equal(checkMcp(res("<html>", { type: "text/html" }), null).status, "skip");
});

// scoring & report ---------------------------------------------------------------------

test("score: critical items weigh 2, warn is half, skip is excluded; ok only if no critical fails", () => {
  const s = score([
    { id: "a", critical: true, status: "pass" },
    { id: "b", critical: true, status: "warn" },
    { id: "c", critical: false, status: "fail" },
    { id: "d", critical: false, status: "skip" },
  ]);
  assert.deepEqual(s, { earned: 3, possible: 5, percent: 60, ok: true });
  assert.equal(score([{ id: "a", critical: true, status: "fail" }]).ok, false);
});

test("report lists every check with its evidence and a score line", () => {
  const out = report("https://e.com", [{ id: "llms", label: "llms.txt", critical: true, status: "pass", url: "https://e.com/llms.txt", evidence: "H1 and 3 links" }]);
  assert.match(out, /PASS/);
  assert.match(out, /https:\/\/e\.com\/llms\.txt/);
  assert.match(out, /Score: 2\/2 \(100%\)/);
});

// CLI args ----------------------------------------------------------------------------------

test("parseArgs validates the URL and flags", () => {
  assert.deepEqual(parseArgs(["https://e.com", "--json"]), { url: "https://e.com/", json: true, mcpPath: "/mcp" });
  assert.deepEqual(parseArgs(["e.com"]).url, "https://e.com/");
  assert.throws(() => parseArgs([]), /usage/i);
  assert.throws(() => parseArgs(["ftp://e.com"]), /http/);
  assert.throws(() => parseArgs(["https://e.com", "--nope"]), /Unknown option/);
});

// regressions -----------------------------------------------------------------------------

test("visible text counts non-Latin scripts, including ones written without spaces", () => {
  const page = (body) => `<html><body><h1>x</h1><p>${body}</p></body></html>`;
  assert.equal(checkVisibleText(page("Мы делаем бухгалтерию для пивоварен. ".repeat(20))).status, "pass");
  assert.equal(checkVisibleText(page("当社は小規模な醸造所向けの会計ソフトを作っています。".repeat(10))).status, "pass");
});

test("an erroring or unreachable robots.txt fails: crawlers must assume disallow (RFC 9309)", () => {
  assert.equal(checkRobots(res("", { status: 503 })).status, "fail");
  assert.equal(checkRobots(res("", { status: 0 })).status, "fail");
});

test("records other than allow/disallow do not end a user-agent group", () => {
  const r = parseRobots("User-agent: GPTBot\nCrawl-delay: 5\nSitemap: https://e.com/s.xml\nUser-agent: ClaudeBot\nDisallow: /\n");
  assert.equal(crawlerAccess(r, "GPTBot"), "blocked");
});

test("noindex check treats 'none' as noindex, without matching other directives or bots", () => {
  const meta = (name, content) => res(`<meta name="${name}" content="${content}">`, { type: "text/html" });
  const hdr = (v) => res("<p>x</p>", { type: "text/html", headers: { "x-robots-tag": v } });
  assert.equal(checkNoindex(meta("robots", "none")).status, "fail");
  assert.equal(checkNoindex(hdr("none")).status, "fail");
  assert.equal(checkNoindex(hdr("googlebot: noindex")).status, "fail");
  assert.equal(checkNoindex(hdr("max-image-preview: none")).status, "pass");
  assert.equal(checkNoindex(meta("robots", "max-image-preview:none")).status, "pass");
  assert.equal(checkNoindex(meta("googlebot-news", "noindex")).status, "pass");
});

test("JSON-LD accepts common Organization subtypes", () => {
  const html = ld({ "@graph": [{ "@type": "Restaurant", name: "E", url: "https://e.com" }, { "@type": "WebSite", name: "E", url: "https://e.com" }] });
  assert.equal(checkJsonLd(html).status, "pass");
});

test("parseArgs accepts a local server given as host:port", () => {
  assert.equal(parseArgs(["localhost:3000"]).url, "http://localhost:3000/");
  assert.equal(parseArgs(["127.0.0.1:3000"]).url, "http://127.0.0.1:3000/");
  assert.equal(parseArgs(["e.com:8080"]).url, "https://e.com:8080/");
});

test("audit probes the redirected origin and decodes sitemap index URLs", async (t) => {
  const seen = [];
  t.mock.method(globalThis, "fetch", async (input, init = {}) => {
    const url = new URL(input);
    seen.push(`${init.method ?? "GET"} ${url.href}`);
    const body = url.pathname === "/sitemap.xml" ? "<sitemapindex><sitemap><loc>https://www.e.com/p.xml?a=1&amp;b=2</loc></sitemap></sitemapindex>" : "";
    const r = new Response(body, { status: 200 });
    Object.defineProperty(r, "url", { value: url.href.replace("//e.com", "//www.e.com") });
    return r;
  });
  await audit("https://e.com/");
  assert.ok(seen.includes("POST https://www.e.com/mcp"), seen.join("\n"));
  assert.ok(seen.includes("GET https://www.e.com/p.xml?a=1&b=2"), seen.join("\n"));
});

test("commented-out markup is ignored", () => {
  const words = Array.from({ length: 80 }, (_, i) => `word${i}`).join(" ");
  assert.equal(checkNoindex(res('<!-- <meta name="robots" content="noindex"> -->', { type: "text/html" })).status, "pass");
  assert.equal(checkJsonLd(`<!-- ${ld({ "@type": "WebSite", name: "E", url: "https://e.com" })} -->`).status, "fail");
  assert.equal(checkVisibleText(`<body><!-- <h1>x</h1> <p>${words}</p> --></body>`).status, "fail");
  assert.equal(markdownTwinUrl("https://e.com/", '<!-- <link rel="alternate" type="text/markdown" href="/old.md"> -->'), "https://e.com/index.md");
  // "<!--" inside a script string is not a comment
  assert.equal(checkNoindex(res('<script>a="<!--"</script><meta name="robots" content="noindex"><!-- x -->', { type: "text/html" })).status, "fail");
});

test("robots.txt is judged by its body, not by a wrong text/html content-type", () => {
  assert.equal(checkRobots(res("User-agent: GPTBot\nDisallow: /\n", { type: "text/html" })).status, "fail");
  assert.equal(checkRobots(res("<!-- built -->\n<!doctype html><p>x</p>", { type: "text/html" })).status, "warn");
});

test("JSON-LD prefers an Organization over an earlier Person, and sees inline entities", () => {
  const site = { "@type": "WebSite", name: "E", url: "https://e.com" };
  const org = { "@type": "Organization", name: "E", url: "https://e.com" };
  assert.equal(checkJsonLd(ld({ "@graph": [{ "@type": "Person", name: "A" }, org, site] })).status, "pass");
  assert.equal(checkJsonLd(ld({ ...site, publisher: org })).status, "pass");
  // an inline stub must not outrank the complete top-level entity
  assert.equal(checkJsonLd(ld({ "@graph": [{ "@type": "WebPage", publisher: { "@type": "Organization", name: "E" } }, org, site] })).status, "pass");
  assert.equal(checkJsonLd(ld({ "@type": "Person", name: "A", url: "https://e.com", mainEntityOfPage: site })).status, "pass");
});

const mockSite = (t, routes, seen = []) =>
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    seen.push(url.href);
    const r = new Response(routes[url.pathname] ?? "", { status: 200 });
    Object.defineProperty(r, "url", { value: url.href });
    return r;
  });
const URLSET = "<urlset><url><loc>https://e.com/</loc><lastmod>2026-01-01</lastmod></url></urlset>";

test("audit follows a sitemap index whose URLs are wrapped in CDATA", async (t) => {
  mockSite(t, { "/sitemap.xml": "<sitemapindex><sitemap><loc><![CDATA[https://e.com/p.xml?a=1&b=2]]></loc></sitemap></sitemapindex>", "/p.xml": URLSET });
  assert.equal((await audit("https://e.com/")).find((c) => c.id === "sitemap").status, "pass");
});

test("audit reads a gzipped child sitemap", async (t) => {
  mockSite(t, { "/sitemap.xml": "<sitemapindex><sitemap><loc>https://e.com/p.xml.gz</loc></sitemap></sitemapindex>", "/p.xml.gz": gzipSync(URLSET) });
  assert.equal((await audit("https://e.com/")).find((c) => c.id === "sitemap").status, "pass");
});

test("MCP says when tools/list has more pages", () => {
  const init = res('{"jsonrpc":"2.0","id":1,"result":{"serverInfo":{"name":"e"}}}', { type: "application/json" });
  const tools = res('{"jsonrpc":"2.0","id":2,"result":{"tools":[{"name":"a"}],"nextCursor":"x"}}', { type: "application/json" });
  assert.match(checkMcp(init, tools).evidence, /at least 1 tools \(more pages\)/);
});

test("the Next.js reference proxy matcher skips only the agent routes, not pages that share a prefix", () => {
  const doc = readFileSync(new URL("../../references/nextjs.md", import.meta.url), "utf8");
  const matcher = new RegExp(`^${JSON.parse(doc.match(/matcher: \[(".*")\]/)[1])}$`);
  for (const p of ["/llms-txt-guide.md", "/mcp-server", "/pricing"]) assert.ok(matcher.test(p), p);
  for (const p of ["/mcp", "/llms.txt", "/llms-full.txt", "/robots.txt", "/md/index"]) assert.ok(!matcher.test(p), p);
});

const sitemapSite = (t, { robots, head = "", routes = {} }) => {
  const seen = [];
  mockSite(t, { "/": `<html><head>${head}</head></html>`, "/robots.txt": robots, ...routes }, seen);
  return seen;
};
const LOCAL = "http://localhost:3000/";
const CANONICAL = '<link rel="canonical" href="https://prod.com/">';

test("auditing a local server stays there when its metadata names the production host", async (t) => {
  const head = `${CANONICAL}<link rel="alternate" type="text/markdown" href="https://prod.com/index.md">`;
  const seen = sitemapSite(t, {
    head,
    robots: "Sitemap: https://prod.com/sitemap.xml\n",
    routes: { "/sitemap.xml": "<sitemapindex><sitemap><loc>https://prod.com/p.xml</loc></sitemap></sitemapindex>", "/p.xml": URLSET },
  });
  await audit(LOCAL);
  assert.deepEqual(seen.filter((u) => u.includes("prod.com")), []);
  for (const p of ["index.md", "sitemap.xml", "p.xml"]) assert.ok(seen.includes(LOCAL + p), p);
});

test("a local server without a canonical link is still not swapped for production", async (t) => {
  const seen = sitemapSite(t, { robots: "Sitemap: https://prod.com/sitemap.xml\n" });
  await audit(LOCAL);
  assert.ok(seen.includes(`${LOCAL}sitemap.xml`), seen.join("\n"));
});

test("a sitemap on a host that isn't the site's own is fetched where it says", async (t) => {
  const seen = sitemapSite(t, { head: CANONICAL, robots: "Sitemap: https://cdn.prod.com/s.xml\n" });
  await audit("https://prod.com/");
  assert.ok(seen.includes("https://cdn.prod.com/s.xml"), seen.join("\n"));
});

test("relative Sitemap lines and child <loc> values resolve", async (t) => {
  const seen = sitemapSite(t, {
    robots: "Sitemap: /maps/index.xml\n",
    routes: { "/maps/index.xml": "<sitemapindex><sitemap><loc>p.xml</loc></sitemap></sitemapindex>", "/maps/p.xml": URLSET },
  });
  assert.equal((await audit("https://e.com/")).find((c) => c.id === "sitemap").status, "pass");
  assert.ok(seen.includes("https://e.com/maps/p.xml"));
});

const INIT = res('{"jsonrpc":"2.0","id":1,"result":{"serverInfo":{"name":"e"}}}', { type: "application/json" });
const toolList = (tools) => res(JSON.stringify({ jsonrpc: "2.0", id: 2, result: { tools } }), { type: "application/json" });

test("MCP warns and names tools that are not declared read-only", () => {
  const safe = { name: "get", annotations: { readOnlyHint: true } };
  const c = checkMcp(INIT, toolList([safe, { name: "delete_all", annotations: { destructiveHint: true } }, { name: "send" }]));
  assert.equal(c.status, "warn");
  assert.match(c.evidence, /not declared read-only: delete_all, send/);
  assert.equal(checkMcp(INIT, toolList([safe])).status, "pass");
});

test("a JSON-RPC error fails the MCP check at any HTTP status", () => {
  const error = '{"jsonrpc":"2.0","id":1,"error":{"code":-32603,"message":"boom"}}';
  assert.equal(checkMcp(res(error, { status: 500 }), null).status, "fail");
});

test("a noindex header aimed at another bot is ignored", () => {
  const hdr = (v) => res("<p>x</p>", { type: "text/html", headers: { "x-robots-tag": v } });
  assert.equal(checkNoindex(hdr("bingbot: noindex")).status, "pass");
  assert.equal(checkNoindex(hdr("googlebot: none")).status, "fail");
});

test("self-closing and custom svg elements don't swallow the page text", () => {
  const words = Array.from({ length: 80 }, (_, i) => `word${i}`).join(" ");
  for (const icon of ["<svg/>", '<svg class="i" />', "<svg-icon></svg-icon>"])
    assert.equal(checkVisibleText(`<body>${icon}<p>${words}</p><svg></svg></body>`).status, "pass", icon);
});

test("markup inside script strings is not read as markup", () => {
  const script = (s) => `<script>const s = '${s}';</script>`;
  assert.equal(checkNoindex(res(script('<meta name="robots" content="noindex">'), { type: "text/html" })).status, "pass");
  assert.match(checkVisibleText(script("<h1>x</h1>")).evidence, /0 <h1>/);
  assert.equal(markdownTwinUrl("https://e.com/", script('<link rel="alternate" type="text/markdown" href="/x.md">')), "https://e.com/index.md");
});

test("the text report neutralises control characters and caps site-controlled text", () => {
  const out = report("https://e.com", [{ id: "mcp", label: "MCP", critical: false, status: "pass", url: "https://e.com/\u001b[2J", evidence: `x\n[PASS] forged\u001b]0;t\u0007${"a".repeat(5000)}` }]);
  assert.ok(!/[\u001b\u0007]/.test(out));
  assert.ok(!/^\[PASS\] forged/m.test(out));
  assert.ok(out.length < 1500);
});

test("every crawler listed in crawlers.md is checked", () => {
  const doc = readFileSync(new URL("../../references/crawlers.md", import.meta.url), "utf8");
  const listed = ["OAI-AdsBot", "Meta-ExternalFetcher", "cohere-ai", "YouBot", "Amzn-SearchBot", "Amzn-User", "MistralAI-Index"];
  for (const bot of listed) {
    assert.ok(doc.includes(`\`${bot}\``), bot);
    assert.ok([...CRITICAL_CRAWLERS, ...OTHER_CRAWLERS].includes(bot), bot);
  }
});

test("the robots fix keeps the * group's Disallow lines, so naming bots doesn't open private paths", () => {
  const c = checkRobots(res("User-agent: GPTBot\nDisallow: /\n"));
  assert.match(c.fix, /repeat every Disallow from the \* group/);

  const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
  const [aiGroup, starGroup] = read("references/nextjs.md").match(/rules: \[(\{[^}]*\}), (\{[^}]*\})\]/).slice(1);
  for (const group of [aiGroup, starGroup]) assert.match(group, /disallow: PRIVATE/);

  const example = read("references/checks.md").match(/```\n(\s*User-agent: GPTBot[\s\S]*?)```/)[1];
  const groups = parseRobots(example.replace(/^ +/gm, "")).groups;
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].rules, groups[1].rules);
  assert.ok(groups[0].rules.some((r) => !r.allow));
});

test("a malformed tools/list warns instead of crashing the audit", () => {
  for (const tools of [{}, [null], [{ name: 1 }], ["a"], "x"]) {
    const c = checkMcp(INIT, toolList(tools));
    assert.equal(c.status, "warn", JSON.stringify(tools));
    assert.match(c.evidence, /malformed/, JSON.stringify(tools));
  }
});

test("a malformed markdown alternate href falls back to the .md path", () => {
  assert.equal(markdownTwinUrl("https://e.com/a", '<link rel="alternate" type="text/markdown" href="http://[">'), "https://e.com/a.md");
});

test("an X-Robots-Tag bot prefix covers the directives after it", () => {
  const status = (v) => checkNoindex(res("<p>x</p>", { type: "text/html", headers: { "x-robots-tag": v } })).status;
  // fetch joins repeated headers with commas, so this may also be a separate, global noindex: warn, don't pass.
  assert.equal(status("bingbot: noarchive, noindex"), "warn");
  assert.equal(status("bingbot: max-image-preview:large, none"), "warn");
  assert.equal(status("bingbot: noindex, nofollow"), "pass");
  assert.equal(status("bingbot: noarchive, nofollow"), "pass");
  assert.equal(status("bingbot: noarchive, googlebot: noindex"), "fail");
  assert.equal(status("googlebot: noarchive, noindex"), "fail");
  assert.equal(status("max-image-preview:large, noindex"), "fail");
  assert.equal(status("unavailable_after: Friday, 25-Jun-10 15:00:00 PST, noindex"), "fail");
  assert.equal(status("noindex, bingbot: noarchive"), "fail");
});

test("a network blip or 429 on a GET is retried; a POST or a 500 isn't", async (t) => {
  const run = async (replies, options) => {
    let calls = 0;
    t.mock.method(globalThis, "fetch", async () => {
      const reply = replies[Math.min(calls++, replies.length - 1)];
      if (reply === "blip") throw new TypeError("fetch failed");
      return new Response("ok", { status: reply });
    });
    const res = await get("https://example.com/robots.txt", options, { baseMs: 1 });
    return [res.status, calls];
  };
  assert.deepEqual(await run(["blip", 429, 200]), [200, 3]);
  assert.deepEqual(await run(["blip"]), [0, 3]);
  assert.deepEqual(await run([500]), [500, 1]);
  assert.deepEqual(await run(["blip"], { method: "POST" }), [0, 1]);
});
