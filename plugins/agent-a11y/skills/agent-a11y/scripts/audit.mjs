#!/usr/bin/env node
// Agent-readiness audit for a public website. Read-only: GET requests, plus one
// JSON-RPC initialize + tools/list to an optional MCP endpoint. Node 22, no deps.
//
//   node audit.mjs <url> [--json] [--mcp-path /mcp]
//
// Exit codes: 0 all critical checks pass · 1 a critical check fails or the site
// can't be reached · 2 usage error.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const VERSION = "0.1.0";
const UA = `agent-a11y-audit/${VERSION} (+https://github.com/xmd512/skills)`;
const TIMEOUT_MS = 15_000;

// Blocking any of these fails the audit. See references/crawlers.md for sources.
export const CRITICAL_CRAWLERS = ["GPTBot", "OAI-SearchBot", "ClaudeBot", "Claude-SearchBot", "PerplexityBot", "Google-Extended"];
// Blocking these only warns (user-triggered fetchers, control tokens, smaller crawlers).
export const OTHER_CRAWLERS = [
  "ChatGPT-User",
  "Claude-User",
  "Perplexity-User",
  "Applebot",
  "Applebot-Extended",
  "Meta-ExternalAgent",
  "Amazonbot",
  "MistralAI-User",
  "DuckAssistBot",
  "CCBot",
  "OAI-AdsBot",
  "Meta-ExternalFetcher",
  "cohere-ai",
  "YouBot",
  "Amzn-SearchBot",
  "Amzn-User",
  "MistralAI-Index",
];

// ---------------------------------------------------------------------------
// helpers

/**
 * @typedef {object} Fetched
 * @property {number} status HTTP status, or 0 when the request itself failed
 * @property {string} url
 * @property {Record<string, string>} headers
 * @property {string} body
 * @property {string} [error] why the request failed, when status is 0
 */
/** @typedef {Fetched | null | undefined} MaybeFetched */
/** @typedef {"pass" | "warn" | "fail" | "skip"} Status */
/**
 * @typedef {object} Check
 * @property {string} id
 * @property {string} label
 * @property {boolean} critical
 * @property {Status} status
 * @property {string} [url]
 * @property {string} evidence
 * @property {string} [fix]
 */

/** @type {(r: MaybeFetched, name: string) => string} */
const header = (r, name) => r?.headers?.[name.toLowerCase()] ?? "";
/** @type {(r: MaybeFetched) => boolean} */
const isHtml = (r) => /text\/html/i.test(header(r, "content-type")) || /^\s*<(!doctype html|html)/i.test(r?.body ?? "");
/**
 * @param {MaybeFetched} r
 * @returns {r is Fetched & { status: 200 }}
 */
const ok = (r) => r?.status === 200;
// robots.txt never starts with "<", so its body decides: some servers label a valid file text/html.
/** @type {(r: MaybeFetched) => boolean} */
const isMarkupBody = (r) => /^\s*</.test(r?.body ?? "");
// Script and style content is matched first, so a "<!--" inside a string isn't read as a comment.
const COMMENT_OR_CODE = /<(script|style)(?=[\s/>])[\s\S]*?<\/\1>|<!--(?:>|->|[\s\S]*?(?:-->|$))/gi;
/** @type {(html: string) => string} */
const stripComments = (html) => html.replace(COMMENT_OR_CODE, (m, element) => (element ? m : " "));
// For reading tags: markup quoted inside a script string isn't on the page.
/** @type {(html: string) => string} */
const stripCommentsAndCode = (html) => html.replace(COMMENT_OR_CODE, " ");
/** @type {(id: string, label: string, critical: boolean, status: Status, url: string | undefined, evidence: string, fix?: string) => Check} */
const check = (id, label, critical, status, url, evidence, fix) => ({ id, label, critical, status, url, evidence, ...(fix && status !== "pass" ? { fix } : {}) });

// ---------------------------------------------------------------------------
// robots.txt (RFC 9309)

/** @typedef {{ allow: boolean, path: string }} RobotsRule */
/** @typedef {{ agents: string[], rules: RobotsRule[] }} RobotsGroup */
/** @typedef {{ groups: RobotsGroup[], sitemaps: string[] }} Robots */
/** @typedef {"allowed" | "partial" | "blocked"} CrawlerAccess */

/**
 * @param {string} text
 * @returns {Robots}
 */
export function parseRobots(text) {
  /** @type {RobotsGroup[]} */
  const groups = [];
  /** @type {string[]} */
  const sitemaps = [];
  /** @type {RobotsGroup | null} */
  let current = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    // Only rules end a run of user-agent lines; other records must not split a group (RFC 9309).
    if (key === "user-agent") {
      if (!lastWasAgent) groups.push((current = { agents: [], rules: [] }));
      /** @type {RobotsGroup} */ (current).agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (key === "sitemap") {
      sitemaps.push(value);
    } else if (key === "allow" || key === "disallow") {
      lastWasAgent = false;
      current?.rules.push({ allow: key === "allow", path: value });
    }
  }
  return { groups, sitemaps };
}

/** @type {(path: string) => RegExp} */
const pattern = (path) => new RegExp(`^${path.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\?\$$/, "$")}`);

/**
 * "allowed" | "partial" | "blocked" for the site root, per RFC 9309 group and longest-match rules.
 * @param {Robots} robots
 * @param {string} bot
 * @returns {CrawlerAccess}
 */
export function crawlerAccess(robots, bot) {
  const named = robots.groups.filter((g) => g.agents.includes(bot.toLowerCase()));
  const groups = named.length ? named : robots.groups.filter((g) => g.agents.includes("*"));
  const rules = groups.flatMap((g) => g.rules).filter((r) => r.path !== "");
  /** @type {(path: string) => boolean} */
  const allowedAt = (path) => {
    const matching = rules.filter((r) => pattern(r.path).test(path));
    matching.sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
    return !matching[0] || matching[0].allow;
  };
  if (!allowedAt("/")) return "blocked";
  return rules.some((r) => !r.allow && !allowedAt(r.path.replace(/[*$]/g, ""))) ? "partial" : "allowed";
}

/**
 * @param {MaybeFetched} r
 * @returns {Check}
 */
export function checkRobots(r) {
  const label = "robots.txt allows AI crawlers";
  if (r && (r.status === 0 || r.status >= 500))
    return check("robots", label, true, "fail", r.url, `robots.txt is unreachable (HTTP ${r.status}). Crawlers must assume everything is disallowed (RFC 9309).`, "Make /robots.txt answer 200, or 404 if there are no rules.");
  if (!ok(r) || isMarkupBody(r))
    return check("robots", label, true, "warn", r?.url, `No robots.txt (HTTP ${r?.status ?? 0}${isMarkupBody(r) ? ", HTML fallback" : ""}). Crawlers default to allowed.`, "Serve /robots.txt that names the AI crawlers with Allow: / and points to the sitemap.");
  const robots = parseRobots(r.body);
  /** @type {(bots: string[]) => [string, CrawlerAccess][]} */
  const access = (bots) => bots.map((b) => [b, crawlerAccess(robots, b)]);
  const critical = access(CRITICAL_CRAWLERS);
  const other = access(OTHER_CRAWLERS);
  const blocked = critical.filter(([, a]) => a === "blocked").map(([b]) => b);
  const blockedOther = other.filter(([, a]) => a === "blocked").map(([b]) => b);
  const partial = [...critical, ...other].filter(([, a]) => a === "partial").map(([b]) => b);
  const fix = "Remove the Disallow: / rules for these user-agents (named groups override User-agent: *), or give them an explicit group with Allow: / and repeat every Disallow from the * group except Disallow: / (a named group replaces *).";
  const parts = [];
  if (blocked.length) parts.push(`critical crawlers blocked: ${blocked.join(", ")}`);
  if (blockedOther.length) parts.push(`other AI crawlers blocked: ${blockedOther.join(", ")}`);
  if (partial.length) parts.push(`some paths disallowed for: ${partial.join(", ")}`);
  const named = [...CRITICAL_CRAWLERS, ...OTHER_CRAWLERS].filter((b) => robots.groups.some((g) => g.agents.includes(b.toLowerCase())));
  if (!parts.length) parts.push(`all ${CRITICAL_CRAWLERS.length + OTHER_CRAWLERS.length} AI crawlers allowed at /${named.length ? ` (${named.length} named explicitly)` : ""}`);
  if (robots.sitemaps.length) parts.push(`Sitemap: ${robots.sitemaps.join(", ")}`);
  const status = blocked.length ? "fail" : blockedOther.length ? "warn" : "pass";
  return check("robots", label, true, status, r.url, parts.join("; "), fix);
}

// ---------------------------------------------------------------------------
// llms.txt / llms-full.txt (https://llmstxt.org)

/**
 * @param {MaybeFetched} r
 * @returns {Check}
 */
export function checkLlmsTxt(r) {
  const label = "/llms.txt";
  const fix = "Serve /llms.txt: an H1 with the site name, a > summary, then ## sections of [title](url): description links (ideally to markdown twins).";
  if (!ok(r)) return check("llms", label, true, "fail", r?.url, `HTTP ${r?.status ?? 0}`, fix);
  if (isHtml(r)) return check("llms", label, true, "fail", r.url, "Returned HTML (likely a catch-all page), not a text file", fix);
  const first = r.body.split(/\r?\n/).find((l) => l.trim());
  const h1 = /^#\s+\S/.test(first ?? "");
  const links = [...r.body.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)].length;
  const evidence = `${h1 ? `H1 "${/** @type {string} */ (first).replace(/^#\s+/, "").trim()}"` : "no H1 title on the first line"}, ${links} links, ${r.body.length} bytes`;
  return check("llms", label, true, h1 && links > 0 ? "pass" : "warn", r.url, evidence, fix);
}

/**
 * @param {MaybeFetched} r
 * @returns {Check}
 */
export function checkLlmsFull(r) {
  const label = "/llms-full.txt";
  const fix = "Serve /llms-full.txt: the llms.txt index followed by every page's markdown.";
  if (!ok(r) || isHtml(r)) return check("llms-full", label, false, "fail", r?.url, isHtml(r) && ok(r) ? "Returned HTML, not text" : `HTTP ${r?.status ?? 0}`, fix);
  return check("llms-full", label, false, "pass", r.url, `${r.body.length} bytes of text`, fix);
}

// ---------------------------------------------------------------------------
// markdown twins

/**
 * @param {string} pageUrl
 * @param {string} html
 * @returns {string}
 */
export function markdownTwinUrl(pageUrl, html) {
  for (const [tag] of stripCommentsAndCode(html).matchAll(/<link\b[^>]*>/gi)) {
    if (/type\s*=\s*["']?text\/markdown/i.test(tag) && /rel\s*=\s*["']?alternate/i.test(tag)) {
      const href = tag.match(/href\s*=\s*["']([^"']+)["']/i)?.[1];
      if (href && URL.canParse(href, pageUrl)) return new URL(href, pageUrl).href;
    }
  }
  const u = new URL(pageUrl);
  const path = u.pathname.replace(/\/+$/, "");
  return new URL(path ? `${path}.md` : "/index.md", u).href;
}

// ---------------------------------------------------------------------------
// URLs named by the site

/** @type {(u: URL) => boolean} */
const isLocal = (u) => /^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\])$/i.test(u.hostname);

/**
 * @param {string} pageUrl
 * @param {string} html
 * @returns {string | null}
 */
function canonicalHost(pageUrl, html) {
  const tag = [...stripCommentsAndCode(html).matchAll(/<link\b[^>]*>/gi)].map(([t]) => t).find((t) => /rel\s*=\s*["']?canonical/i.test(t));
  const href = tag?.match(/href\s*=\s*["']([^"']+)["']/i)?.[1];
  return href && URL.canParse(href, pageUrl) ? new URL(href, pageUrl).host : null;
}

// A local or preview server often names production in absolute URLs (metadataBase). Fetch those from the
// audited origin, or the audit scores production instead of the change. Other hosts (a CDN) are left alone.
/**
 * @param {string} value
 * @param {string} base
 * @param {string} pageUrl
 * @param {string | null} ownHost
 * @returns {string}
 */
function toAudited(value, base, pageUrl, ownHost) {
  if (!URL.canParse(value, base)) return value;
  const u = new URL(value, base);
  const site = new URL(pageUrl);
  const swap = isLocal(site) || (u.host === ownHost && !isLocal(u));
  return swap ? new URL(u.pathname + u.search, site.origin).href : u.href;
}

/** @type {(r: MaybeFetched) => boolean} */
const isMarkdown = (r) => ok(r) && /text\/markdown/i.test(header(r, "content-type")) && !isHtml(r);

/**
 * @param {MaybeFetched} dotMd
 * @param {MaybeFetched} accept
 * @param {string} twinUrl
 * @returns {Check}
 */
export function checkMarkdownTwin(dotMd, accept, twinUrl) {
  const label = "Markdown twins (.md URL and Accept: text/markdown)";
  const fix = "Serve each page as text/markdown at <page>.md and when requested with Accept: text/markdown (add Vary: Accept); link it with <link rel=\"alternate\" type=\"text/markdown\">.";
  const a = isMarkdown(dotMd);
  const b = isMarkdown(accept);
  /** @type {(r: MaybeFetched) => string} */
  const describe = (r) => `HTTP ${r?.status ?? 0} ${header(r, "content-type") || "no content-type"}`;
  const evidence = `${twinUrl}: ${a ? "markdown" : describe(dotMd)}; Accept: text/markdown on the page: ${b ? "markdown" : describe(accept)}`;
  return check("markdown", label, false, a && b ? "pass" : a || b ? "warn" : "fail", twinUrl, evidence, fix);
}

// ---------------------------------------------------------------------------
// JSON-LD

/**
 * A JSON-LD node. The audited site controls it: only the shape of "@type" is assumed.
 * @typedef {{ "@type"?: string | string[], [key: string]: unknown }} JsonLdNode
 */

/**
 * @param {string} html
 * @returns {{ nodes: JsonLdNode[], errors: string[] }}
 */
export function extractJsonLd(html) {
  /** @type {JsonLdNode[]} */
  const nodes = [];
  /** @type {string[]} */
  const errors = [];
  for (const [, attrs, body] of stripComments(html).matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/type\s*=\s*["']?application\/ld\+json/i.test(attrs)) continue;
    try {
      const data = JSON.parse(body.trim());
      for (const item of [data].flat()) nodes.push(...(Array.isArray(item?.["@graph"]) ? item["@graph"] : [item]));
    } catch (e) {
      errors.push(/** @type {Error} */ (e).message);
    }
  }
  return { nodes, errors };
}

const ORG_TYPES = new Set(["Organization", "Corporation", "LocalBusiness", "ProfessionalService", "OnlineBusiness", "NGO", "NewsMediaOrganization", "MedicalOrganization", "ResearchOrganization", "SportsOrganization", "CollegeOrUniversity", "Store", "Restaurant", "FoodEstablishment", "Hotel", "Dentist", "Airline", "EducationalOrganization", "GovernmentOrganization", "Person"]);
const REQUIRED = { Organization: ["name", "url"], WebSite: ["name", "url"] };
/** @typedef {keyof typeof REQUIRED} EntityKind */

/** @type {(n: JsonLdNode | null | undefined) => string[]} */
const types = (n) => /** @type {string[]} */ ([n?.["@type"]].flat().filter(Boolean));

/**
 * The top-level nodes followed by every typed entity declared inline (WebSite.publisher and the like).
 * @param {JsonLdNode[]} nodes
 * @returns {JsonLdNode[]}
 */
function withNested(nodes) {
  const found = [...nodes];
  /** @type {(value: unknown) => void} */
  const walk = (value) => {
    if (!value || typeof value !== "object") return;
    for (const child of Object.values(value)) {
      if (types(child).length) found.push(child);
      walk(child);
    }
  };
  nodes.forEach(walk);
  return found;
}

/**
 * @param {string} html
 * @returns {Check}
 */
export function checkJsonLd(html) {
  const label = "JSON-LD entities";
  const fix = "Add a <script type=\"application/ld+json\"> @graph with an Organization (name, url, logo, sameAs) and a WebSite (name, url), referenced by @id from each page's WebPage.";
  const { nodes, errors } = extractJsonLd(html);
  if (errors.length) return check("jsonld", label, true, "fail", undefined, `${errors.length} JSON-LD block(s) do not parse: ${errors[0]}`, fix);
  if (!nodes.length) return check("jsonld", label, true, "fail", undefined, "No application/ld+json script in the HTML", fix);
  const entities = withNested(nodes);
  const all = [...new Set(entities.flatMap(types))];
  const problems = [];
  // Prefer a node with the required fields: an inline stub shouldn't outrank the full entity.
  /** @type {(kind: EntityKind, candidates: JsonLdNode[]) => JsonLdNode | undefined} */
  const best = (kind, candidates) => candidates.find((n) => REQUIRED[kind].every((k) => n[k])) ?? candidates[0];
  const orgs = entities.filter((n) => types(n).some((t) => ORG_TYPES.has(t)));
  // A Person (an article author, say) stands in only when there is no organization.
  const notPeople = orgs.filter((n) => types(n).some((t) => t !== "Person" && ORG_TYPES.has(t)));
  const org = best("Organization", notPeople.length ? notPeople : orgs);
  const site = best("WebSite", entities.filter((n) => types(n).includes("WebSite")));
  if (!org) problems.push("no Organization (or Person) entity");
  if (!site) problems.push("no WebSite entity");
  for (const [kind, node] of /** @type {const} */ ([["Organization", org], ["WebSite", site]])) {
    const missing = node ? REQUIRED[kind].filter((k) => !node[k]) : [];
    if (missing.length) problems.push(`${kind} missing ${missing.join(", ")}`);
  }
  const evidence = `${nodes.length} node(s): ${all.join(", ")}${problems.length ? `; ${problems.join("; ")}` : ""}`;
  return check("jsonld", label, true, problems.length ? "warn" : "pass", undefined, evidence, fix);
}

// ---------------------------------------------------------------------------
// indexability and server-rendered text

// "none" means noindex, nofollow. Whole directives only, so max-image-preview:none doesn't count.
const NOINDEX = /^(noindex|none)$/i;
// "bot: a, b" scopes what follows to that bot. These directives also use a colon but name no bot.
const BOT_PREFIX = /^(?!(?:max-snippet|max-image-preview|max-video-preview|unavailable_after)\s*:)([a-z][\w-]*)\s*:\s*/i;

// "fail" for a noindex aimed at every bot or Googlebot; "warn" when it only follows another bot's directives,
// because fetch joins repeated headers with commas and it may have been a separate header for every bot.
/**
 * @param {string} value
 * @returns {"pass" | "warn" | "fail"}
 */
function headerNoindex(value) {
  /** @type {string | null} */
  let bot = null;
  /** @type {"pass" | "warn"} */
  let verdict = "pass";
  for (const part of value.split(",").map((v) => v.trim())) {
    const prefix = part.match(BOT_PREFIX);
    if (prefix) bot = prefix[1].toLowerCase();
    if (!NOINDEX.test(part.slice(prefix?.[0].length ?? 0))) continue;
    if (!bot || bot === "googlebot") return "fail";
    if (!prefix) verdict = "warn";
  }
  return verdict;
}

/**
 * @param {Fetched} r
 * @returns {Check}
 */
export function checkNoindex(r) {
  const label = "No noindex on the page";
  /** @type {(value: string) => boolean} */
  const blocksIndex = (value) => value.split(",").some((v) => NOINDEX.test(v.trim()));
  const metas = [...stripCommentsAndCode(r.body ?? "").matchAll(/<meta\b[^>]*>/gi)]
    .map(([t]) => t)
    .filter((t) => /name\s*=\s*["']?(robots|googlebot)(?![\w-])/i.test(t) && blocksIndex(t.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s/>]+))/i)?.slice(1).find((v) => v !== undefined) ?? ""));
  const hdr = headerNoindex(header(r, "x-robots-tag"));
  const found = [...metas, ...(hdr === "fail" ? [`X-Robots-Tag: ${header(r, "x-robots-tag")}`] : [])];
  const unclear = hdr === "warn" ? `X-Robots-Tag: ${header(r, "x-robots-tag")} (the noindex follows another bot's prefix; sent as a separate header it would apply to every crawler)` : null;
  const status = found.length ? "fail" : unclear ? "warn" : "pass";
  return check("noindex", label, true, status, r.url, found.length ? `Found ${found.join(" and ")}` : (unclear ?? "No noindex meta tag or X-Robots-Tag header"), "Remove noindex from public pages (keep it only on private or duplicate URLs).");
}

/**
 * @param {string} html
 * @returns {Check}
 */
export function checkVisibleText(html) {
  const label = "Content readable without JavaScript";
  const markup = stripCommentsAndCode(html);
  // Only foreign elements such as <svg/> can close themselves; drop those first so they don't open a strip.
  const text = markup
    .replace(/<svg(?=[\s/>])[^>]*\/>/gi, " ")
    .replace(/<(noscript|template|svg)(?=[\s/>])[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ");
  // Chinese, Japanese and Thai don't separate words with spaces: count about two characters as a word.
  const unspaced = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu;
  const spaced = text.replace(unspaced, " ").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  const words = spaced + Math.floor((text.match(unspaced)?.length ?? 0) / 2);
  const h1 = (markup.match(/<h1[\s>]/gi) ?? []).length;
  const status = words >= 50 ? "pass" : words >= 10 ? "warn" : "fail";
  return check("visible-text", label, true, status, undefined, `${words} words of text and ${h1} <h1> in the raw HTML`, "Render the page's copy on the server (SSR/SSG); keep client components for interaction only.");
}

// ---------------------------------------------------------------------------
// sitemap

/**
 * @param {MaybeFetched} r
 * @param {string} url
 * @returns {Check}
 */
export function checkSitemap(r, url) {
  const label = "sitemap.xml with lastmod";
  const fix = "Serve /sitemap.xml listing every public page with <lastmod>, and reference it from robots.txt.";
  if (!ok(r) || isHtml(r)) return check("sitemap", label, false, "fail", url, isHtml(r) && ok(r) ? "Returned HTML, not XML" : `HTTP ${r?.status ?? 0}`, fix);
  const urls = r.body.match(/<url[\s>][\s\S]*?<\/url>/gi) ?? [];
  if (!urls.length) return check("sitemap", label, false, "fail", url, "No <url> entries", fix);
  const withLastmod = urls.filter((u) => /<lastmod>/i.test(u)).length;
  const status = withLastmod === urls.length ? "pass" : "warn";
  return check("sitemap", label, false, status, url, `${urls.length} URLs, ${withLastmod} with <lastmod>`, fix);
}

// ---------------------------------------------------------------------------
// MCP (optional)

/** @typedef {{ serverInfo?: { name?: unknown, version?: unknown }, tools?: unknown, nextCursor?: unknown }} RpcResult */
/**
 * A JSON-RPC 2.0 message from the audited server: only `jsonrpc` is checked, the rest is untrusted.
 * @typedef {object} RpcMessage
 * @property {"2.0"} jsonrpc
 * @property {{ message?: unknown }} [error]
 * @property {RpcResult} [result]
 */

/**
 * @param {string | null | undefined} body
 * @returns {RpcMessage | null}
 */
export function parseRpc(body) {
  /** @type {(s: string) => RpcMessage | null} */
  const tryParse = (s) => {
    try {
      const v = JSON.parse(s);
      return v && v.jsonrpc === "2.0" ? v : null;
    } catch {
      return null;
    }
  };
  const direct = tryParse((body ?? "").trim());
  if (direct) return direct;
  const events = (body ?? "").split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => tryParse(l.slice(5).trim())).filter(Boolean);
  return events.at(-1) ?? null;
}

/**
 * @param {MaybeFetched} init
 * @param {MaybeFetched} tools
 * @returns {Check}
 */
export function checkMcp(init, tools) {
  const label = "MCP endpoint (optional, read-only)";
  const url = init?.url;
  // A JSON-RPC error is a broken server whatever the HTTP status.
  const rpc = parseRpc(init?.body);
  if (!rpc || (!ok(init) && !rpc.error)) return check("mcp", label, false, "skip", url, `No MCP server found (HTTP ${init?.status ?? 0})`);
  if (rpc.error || !rpc.result) return check("mcp", label, false, "fail", url, `initialize returned an error: ${rpc.error?.message ?? "no result"}`, "Fix the MCP server's initialize handler.");
  const info = rpc.result.serverInfo ?? {};
  const list = tools ? parseRpc(tools.body) : null;
  const listed = list?.result?.tools;
  if (!listed) return check("mcp", label, false, "warn", url, `initialize OK (${info.name ?? "unnamed"}), but tools/list failed`, "Make tools/list work without auth for public, read-only tools.");
  // The audited server controls this body: don't assume its shape.
  if (!Array.isArray(listed) || !listed.every((t) => typeof t?.name === "string"))
    return check("mcp", label, false, "warn", url, `initialize OK (${info.name ?? "unnamed"}), but tools/list returned a malformed tool list`, "Return result.tools as an array of objects, each with a string name.");
  const names = listed.map((t) => t.name);
  const count = /** @type {{ result: RpcResult }} */ (list).result.nextCursor ? `at least ${names.length} tools (more pages)` : `${names.length} tools`;
  const unsafe = listed.filter((t) => t.annotations?.readOnlyHint !== true || t.annotations?.destructiveHint === true).map((t) => t.name);
  // The offenders go before the full list, so a long list can't truncate them out of the report.
  const evidence = [`${info.name ?? "server"} ${info.version ?? ""}`.trim(), ...(unsafe.length ? [`not declared read-only: ${unsafe.join(", ")}`] : []), `${count}: ${names.join(", ")}`].join("; ");
  return check("mcp", label, false, unsafe.length ? "warn" : "pass", url, evidence, "Set readOnlyHint: true and destructiveHint: false on public tools, or put tools that write behind auth.");
}

// ---------------------------------------------------------------------------
// score and report

const WEIGHT = { pass: 1, warn: 0.5, fail: 0 };
/** @typedef {{ earned: number, possible: number, percent: number, ok: boolean }} Score */

/**
 * @param {Check[]} results
 * @returns {Score}
 */
export function score(results) {
  let earned = 0;
  let possible = 0;
  for (const r of results) {
    if (r.status === "skip") continue;
    const w = r.critical ? 2 : 1;
    possible += w;
    earned += w * WEIGHT[r.status];
  }
  return { earned, possible, percent: possible ? Math.round((earned / possible) * 100) : 0, ok: !results.some((r) => r.critical && r.status === "fail") };
}

// Evidence and URLs quote the audited site: no forged report lines, escape codes or floods.
/** @type {(text: string) => string} */
const clean = (text) => String(text).replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]+/g, " ").slice(0, 600);

/**
 * @param {string} site
 * @param {Check[]} results
 * @returns {string}
 */
export function report(site, results) {
  const s = score(results);
  const lines = [`Agent-readiness audit: ${site}`, ""];
  for (const r of results) {
    lines.push(`[${r.status.toUpperCase().padEnd(4)}] ${r.label}${r.critical ? " (critical)" : ""}`);
    if (r.url) lines.push(`       ${clean(r.url)}`);
    lines.push(`       ${clean(r.evidence)}`);
    if (r.fix) lines.push(`       fix: ${r.fix}`);
  }
  const failing = results.filter((r) => r.critical && r.status === "fail").length;
  lines.push("", `Score: ${s.earned}/${s.possible} (${s.percent}%) · critical: ${failing ? `${failing} failing` : "all pass"}`);
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// CLI

/** @typedef {{ url: string, json: boolean, mcpPath: string }} Args */

/**
 * @param {string[]} argv
 * @returns {Args}
 */
export function parseArgs(argv) {
  const usage = "Usage: node audit.mjs <url> [--json] [--mcp-path /mcp]";
  /** @type {string | null} */
  let url = null;
  let json = false;
  let mcpPath = "/mcp";
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") json = true;
    else if (a === "--mcp-path") mcpPath = argv[++i] ?? "/mcp";
    else if (a === "-h" || a === "--help") throw new Error(usage);
    else if (a.startsWith("-")) throw new Error(`Unknown option ${a}. ${usage}`);
    else url = a;
  }
  if (!url) throw new Error(usage);
  let parsed;
  try {
    // "host:3000" is a host and port, not a scheme; local servers default to http.
    const hasScheme = /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(url);
    const local = /^(localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/i.test(url);
    parsed = new URL(hasScheme ? url : `${local ? "http" : "https"}://${url}`);
  } catch {
    throw new Error(`"${url}" is not a valid URL. ${usage}`);
  }
  if (!/^https?:$/.test(parsed.protocol)) throw new Error(`Only http(s) URLs can be audited, got ${parsed.protocol}`);
  return { url: parsed.href, json, mcpPath };
}

// Sitemaps are often served as .gz files, which fetch doesn't unpack. The cap is the sitemap protocol's 50 MB.
/**
 * @param {Buffer} bytes
 * @returns {string}
 */
function decode(bytes) {
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    try {
      bytes = gunzipSync(bytes, { maxOutputLength: 50 * 1024 * 1024 });
    } catch {
      // Corrupt or oversized: leave it unreadable so the check reports it.
    }
  }
  return new TextDecoder().decode(bytes);
}

/** @typedef {{ method?: string, headers?: Record<string, string>, body?: string }} RequestOptions */
/** @typedef {Error & { cause?: { code?: string, message?: string } }} FetchError */

/**
 * GETs are retried with backoff and jitter on network errors and 429; POSTs aren't, they may not be repeatable.
 * @param {string} url
 * @param {RequestOptions} [options]
 * @param {{ retries?: number, baseMs?: number }} [backoff]
 * @returns {Promise<Fetched>}
 */
export async function get(url, options = {}, { retries = 2, baseMs = 300 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const res = await request(url, options);
    const transient = res.status === 0 || res.status === 429;
    if (!transient || attempt >= retries || (options.method ?? "GET") !== "GET") return res;
    await new Promise((done) => setTimeout(done, baseMs * 2 ** attempt * (1 + Math.random())));
  }
}

/**
 * @param {string} url
 * @param {RequestOptions} [options]
 * @returns {Promise<Fetched>}
 */
async function request(url, { method = "GET", headers = {}, body } = {}) {
  try {
    const r = await fetch(url, { method, body, redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "user-agent": UA, ...headers } });
    return { status: r.status, url: r.url || url, headers: Object.fromEntries(r.headers), body: decode(Buffer.from(await r.arrayBuffer())) };
  } catch (e) {
    const err = /** @type {FetchError} */ (e);
    const reason = err.name === "TimeoutError" ? `timed out after ${TIMEOUT_MS / 1000}s` : (err.cause?.code ?? err.cause?.message ?? err.message);
    return { status: 0, url, headers: {}, body: "", error: reason };
  }
}

/**
 * @param {string} endpoint
 * @returns {Promise<[Fetched, Fetched | null]>}
 */
async function probeMcp(endpoint) {
  const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" };
  /** @type {(id: number | null, method: string, params?: unknown) => string} */
  const rpc = (id, method, params) => JSON.stringify({ jsonrpc: "2.0", ...(id ? { id } : {}), method, params });
  const init = await get(endpoint, { method: "POST", headers, body: rpc(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "agent-a11y-audit", version: VERSION } }) });
  if (!parseRpc(init.body)?.result) return [init, null];
  const session = init.headers["mcp-session-id"];
  const h = session ? { ...headers, "mcp-session-id": session, "mcp-protocol-version": "2025-06-18" } : headers;
  await get(endpoint, { method: "POST", headers: h, body: rpc(null, "notifications/initialized") });
  return [init, await get(endpoint, { method: "POST", headers: h, body: rpc(2, "tools/list", {}) })];
}

/**
 * @param {string} pageUrl
 * @param {{ mcpPath?: string }} [options]
 * @returns {Promise<Check[]>}
 */
export async function audit(pageUrl, { mcpPath = "/mcp" } = {}) {
  // The page goes first: after a redirect (apex to www), probe the final origin. A 301/302 would turn the MCP POST into a GET.
  const page = await get(pageUrl, { headers: { accept: "text/html" } });
  if (page.status === 0) throw new Error(`Could not reach ${pageUrl}: ${page.error}`);
  if (page.status >= 400) throw new Error(`${pageUrl} returned HTTP ${page.status}`);
  /** @type {(p: string) => string} */
  const at = (p) => new URL(p, new URL(page.url).origin).href;
  const [robots, llms, llmsFull, accept, [init, tools]] = await Promise.all([
    get(at("/robots.txt")),
    get(at("/llms.txt")),
    get(at("/llms-full.txt")),
    get(page.url, { headers: { accept: "text/markdown" } }),
    probeMcp(at(mcpPath)),
  ]);

  const ownHost = canonicalHost(page.url, page.body);
  /** @type {(value: string, base: string) => string} */
  const own = (value, base) => toAudited(value, base, page.url, ownHost);
  const twinUrl = own(markdownTwinUrl(page.url, page.body), page.url);
  const listed = ok(robots) && !isMarkupBody(robots) && parseRobots(robots.body).sitemaps[0];
  const sitemapUrl = listed ? own(listed, robots.url) : at("/sitemap.xml");
  const [dotMd, sitemapRes] = await Promise.all([get(twinUrl), get(sitemapUrl)]);
  let sitemap = sitemapRes;
  let sitemapAt = sitemapUrl;
  const loc = /<sitemapindex/i.test(sitemap.body) && sitemap.body.match(/<loc>\s*(?:<!\[CDATA\[\s*([^\s]+?)\s*\]\]>|([^<\s]+))\s*<\/loc>/i);
  // Entities are decoded only outside CDATA.
  const child = loc && own(loc[1] ?? loc[2].replace(/&amp;/g, "&"), sitemapRes.url);
  if (child) [sitemap, sitemapAt] = [await get(child), child];

  /** @type {(c: Check, url: string) => Check} */
  const withUrl = (c, url) => ({ ...c, url: c.url ?? url });
  return [
    checkRobots(robots),
    checkLlmsTxt(llms),
    checkLlmsFull(llmsFull),
    checkMarkdownTwin(dotMd, accept, twinUrl),
    withUrl(checkJsonLd(page.body), page.url),
    checkNoindex(page),
    withUrl(checkVisibleText(page.body), page.url),
    checkSitemap(sitemap, sitemapAt),
    checkMcp(init, tools),
  ];
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(/** @type {Error} */ (e).message);
    process.exit(2);
  }
  try {
    const results = await audit(args.url, args);
    const s = score(results);
    console.log(args.json ? JSON.stringify({ url: args.url, score: s, checks: results }, null, 2) : report(args.url, results));
    process.exit(s.ok ? 0 : 1);
  } catch (e) {
    console.error(`Audit failed: ${/** @type {Error} */ (e).message}`);
    process.exit(1);
  }
}

// Compare real paths so the CLI also runs when invoked through a symlink (e.g. a plugin cache).
const invokedDirectly = () => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
};
if (process.argv[1] && invokedDirectly()) main();
