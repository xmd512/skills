# Next.js App Router recipe

Sketches, not drop-ins: adapt names to the repo. Next.js 16 renamed `middleware.ts` → `proxy.ts` (`export function proxy`); on Next ≤ 15 use `middleware.ts` / `export function middleware`. Read the installed version's docs (`node_modules/next/dist/docs/`) before writing code.

## Layout
```
src/content/            # single source of truth: site entity, pages, services, posts (typed)
src/lib/routes.ts       # registry of public pages: path, title, description, section
src/lib/markdown.ts     # renderMarkdown(path) for each page kind
src/lib/llms.ts         # llmsTxt(), llmsFullTxt()
src/lib/jsonld.ts       # graph builders with stable @ids
src/lib/crawlers.ts     # AI_CRAWLERS + robotsRules()
src/lib/mcp.ts          # optional read-only MCP server
src/app/robots.ts  src/app/sitemap.ts  src/app/llms.txt/route.ts  src/app/llms-full.txt/route.ts
src/app/md/[...path]/route.ts  src/app/mcp/route.ts  src/proxy.ts
```
Adding a page = content + `routes.ts` entry + a `markdown.ts` case + the page. The tests below fail until all exist; that's the point.

## Acceptance tests
Write these first (Playwright `request` fixture: raw HTTP, no JavaScript), then make them pass.
```ts
import { expect, test } from "@playwright/test";
import { routes, markdownPath } from "../src/lib/routes";
import { AI_CRAWLERS } from "../src/lib/crawlers";

const jsonLd = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

for (const r of routes) {
  test(`${r.path} is legible without JS and has entities`, async ({ request }) => {
    const html = await (await request.get(r.path)).text();
    expect(html).toMatch(/<h1[\s>]/);
    expect(html).not.toMatch(/name="robots"[^>]*noindex/);
    const types = jsonLd(html).flatMap((b) => b["@graph"] ?? [b]).flatMap((n) => n["@type"]);
    expect(types).toEqual(expect.arrayContaining(["WebPage", "Organization"]));
  });
  test(`${r.path} has a markdown twin`, async ({ request }) => {
    const res = await request.get(markdownPath(r.path));
    expect(res.headers()["content-type"]).toContain("text/markdown");
    expect(await res.text()).toMatch(/^# /);
  });
}

test("Accept: text/markdown gets markdown; browsers still get HTML", async ({ request }) => {
  const md = await request.get("/", { headers: { accept: "text/markdown" } });
  expect(md.headers()["content-type"]).toContain("text/markdown");
  const html = await request.get("/", { headers: { accept: "text/html,*/*;q=0.8" } });
  expect(html.headers()["content-type"]).toContain("text/html");
});

test("llms.txt indexes every page", async ({ request }) => {
  const txt = await (await request.get("/llms.txt")).text();
  expect(txt).toMatch(/^# \S/);
  for (const r of routes) expect(txt).toContain(markdownPath(r.path));
  expect((await request.get("/llms-full.txt")).status()).toBe(200);
});

test("robots.txt names AI crawlers and the sitemap; sitemap has lastmod", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  for (const bot of AI_CRAWLERS) expect(robots).toContain(`User-Agent: ${bot}`);
  expect(robots).toMatch(/Sitemap: https?:\/\/\S+\/sitemap\.xml/);
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml.match(/<lastmod>/g)?.length).toBe(routes.length);
});
```
Unit-test the pure renderers too (e.g. every page kind renders markdown starting with `# {title}`; every graph has one Organization `@id`).

## Routes registry
```ts
export type SiteRoute = { path: string; title: string; description: string; section: "Company" | "Docs" | "Legal" };
export const routes: SiteRoute[] = [/* built from src/content */];
export const findRoute = (p: string) => routes.find((r) => r.path === p);
export const markdownPath = (p: string) => (p === "/" ? "/index.md" : `${p}.md`);
export const absoluteUrl = (p: string) => new URL(p, site.url).href;
```

## robots.ts and sitemap.ts
```ts
// src/lib/crawlers.ts — tokens from references/crawlers.md
export const AI_CRAWLERS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User",
  "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot", "Applebot-Extended", "Meta-ExternalAgent", "Amazonbot"] as const;

// src/app/robots.ts
// A named group replaces `*` for those bots: list every path `*` disallows (keep the existing ones) and use it in both.
const PRIVATE: string[] = []; // e.g. ["/admin", "/api/"]
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: [...AI_CRAWLERS], allow: "/", disallow: PRIVATE }, { userAgent: "*", allow: "/", disallow: PRIVATE }], sitemap: `${site.url}/sitemap.xml` };
}
// src/app/sitemap.ts — lastModified from a content date (bump it when copy changes), not new Date()
export default function sitemap(): MetadataRoute.Sitemap {
  return routes.map((r) => ({ url: absoluteUrl(r.path), lastModified: site.updated }));
}
```

## JSON-LD
```ts
const ORG_ID = `${site.url}/#organization`;
export const organization = () => ({ "@type": "Organization", "@id": ORG_ID, name: site.name, url: site.url, logo: site.logo, sameAs: site.sameAs });
export const website = () => ({ "@type": "WebSite", "@id": `${site.url}/#website`, name: site.name, url: site.url, publisher: { "@id": ORG_ID } });
export const pageGraph = (r: SiteRoute) => ({
  "@context": "https://schema.org",
  "@graph": [organization(), website(), { "@type": "WebPage", "@id": `${absoluteUrl(r.path)}#webpage`, url: absoluteUrl(r.path), name: r.title, description: r.description, isPartOf: { "@id": `${site.url}/#website` }, about: { "@id": ORG_ID } }],
});
// In the page (server component):
<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(pageGraph(route)).replace(/</g, "\\u003c") }} />
```
Escape `<` so content can't close the script tag. Add the markdown alternate in metadata: `alternates: { canonical: path, types: { "text/markdown": markdownPath(path) } }`.

## llms.txt and llms-full.txt
```ts
// src/lib/llms.ts
export function llmsTxt() {
  const sections = [...new Set(routes.map((r) => r.section))].map((s) =>
    `## ${s}\n\n` + routes.filter((r) => r.section === s).map((r) => `- [${r.title}](${absoluteUrl(markdownPath(r.path))}): ${r.description}`).join("\n"));
  return [`# ${site.name}`, `> ${site.description}`, ...sections].join("\n\n") + "\n";
}
export const llmsFullTxt = () => [llmsTxt(), ...routes.map((r) => renderMarkdown(r.path)).filter(Boolean)].join("\n---\n\n");

// src/app/llms.txt/route.ts (same shape for llms-full.txt)
export function GET() {
  return new Response(llmsTxt(), { headers: { "content-type": "text/plain; charset=utf-8" } });
}
```

## Markdown twins
```ts
// src/app/md/[...path]/route.ts
export function generateStaticParams() {
  return routes.map((r) => ({ path: r.path === "/" ? ["index"] : r.path.slice(1).split("/") }));
}
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const p = (await params).path.join("/");
  const md = renderMarkdown(p === "index" ? "/" : `/${p}`);
  if (!md) return new Response("Not found\n", { status: 404 });
  return new Response(md, { headers: { "content-type": "text/markdown; charset=utf-8", "x-robots-tag": "noindex" } });
}

// src/proxy.ts (middleware.ts on Next ≤ 15)
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const toMd = (p: string) => new URL(`/md${p === "/" ? "/index" : p}`, req.url);
  if (pathname.endsWith(".md")) {
    const page = pathname === "/index.md" ? "/" : pathname.slice(0, -3);
    return findRoute(page) ? NextResponse.rewrite(toMd(page)) : NextResponse.next();
  }
  const accept = req.headers.get("accept") ?? "";
  if (accept.includes("text/markdown") && !accept.includes("text/html") && findRoute(pathname)) {
    const res = NextResponse.rewrite(toMd(pathname));
    res.headers.set("vary", "accept");
    return res;
  }
  const res = NextResponse.next();
  if (findRoute(pathname)) res.headers.set("vary", "accept"); // the HTML varies too, or a CDN serves it to agents
  return res;
}
export const config = { matcher: ["/((?!_next/|api/|mcp(?:/|$)|llms(?:-full)?\\.txt$|md/|robots\\.txt$|sitemap\\.xml$|.*\\.(?:png|jpg|svg|ico|webp|woff2?)$).*)"] };
```
`renderMarkdown(path)` switches on the route's kind and builds markdown from the same content objects the page renders. Start with `# {title}`, then the definitional summary, then sections.

## Optional: read-only MCP route
Only with the user's go-ahead: it's new surface area and usually a new dependency (`@modelcontextprotocol/sdk` or the v2 `@modelcontextprotocol/server`, plus `zod`).
```ts
// src/lib/mcp.ts
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const server = new McpServer({ name: site.name, version: "1.0.0" }, { instructions: "What this site is and which tool to call when." });
server.registerTool("list_pages", { description: "List public pages with summaries and URLs.", annotations: READ_ONLY },
  async () => ({ content: [{ type: "text", text: JSON.stringify(routes) }], structuredContent: { routes } }));
// src/app/mcp/route.ts: export the SDK's Streamable HTTP handler as GET, POST and DELETE.
```
Test: `POST /mcp` with `tools/list` returns 200 and the tool names. Tools return data only; to "contact" the business, return a `mailto:` link for the user to send, never send on their behalf. Mention the endpoint in llms.txt.
