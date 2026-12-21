#!/usr/bin/env node
// Mobile-readiness audit for a public web page. Read-only: GET requests for the
// page, its stylesheets, its render-blocking scripts and its manifest. The
// checks that need a rendered page are judged from a measurements file made
// with measure.mjs, and are NOT CHECKED without one. Node 22, no deps.
//
//   node audit.mjs <url> [--json] [--measurements <file.json>]
//
// Exit codes: 0 no critical check fails · 1 a critical check fails or the page
// can't be reached · 2 usage error.
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const VERSION = "0.1.0";
const UA = `mobile-a11y-audit/${VERSION} (+https://github.com/xmd512/skills)`;
const TIMEOUT_MS = 15_000;
const MAX_RESOURCES = 10;

// Thresholds, with their sources (references/checks.md gives the links).
const TARGET_MIN = 24; // WCAG 2.2 SC 2.5.8 Target Size (Minimum), AA
const TARGET_GOOD = 44; // WCAG 2.2 SC 2.5.5 Target Size (Enhanced), AAA
const REFLOW_WIDTH = 320; // WCAG 2.2 SC 1.4.10 Reflow, AA
const ZOOM_MIN = 2; // axe meta-viewport; WCAG 1.4.4 Resize Text asks for 200%
const ZOOM_GOOD = 5; // axe meta-viewport-large (best practice)
const TEXT_MIN = 12; // Lighthouse font-size audit (removed in Lighthouse 13)
const SMALL_TEXT_SHARE = 0.4; // the same audit: 40% or more of the text under 12 px
const CONTROL_TEXT_MIN = 16; // Safari on iOS zooms a focused control under 16 px (observed behaviour, not a spec)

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
/** @typedef {"pass" | "warn" | "fail" | "skip" | "unchecked"} Status */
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
/** @typedef {import("./measure.mjs").Viewport} Viewport */
/** @typedef {Record<string, string>} Attrs */

/** @type {(r: MaybeFetched, name: string) => string} */
const header = (r, name) => r?.headers?.[name.toLowerCase()] ?? "";
/** @type {(r: MaybeFetched) => boolean} */
const isHtml = (r) => /text\/html/i.test(header(r, "content-type")) || /^\s*<(!doctype html|html)/i.test(r?.body ?? "");
/**
 * @param {MaybeFetched} r
 * @returns {r is Fetched & { status: 200 }}
 */
const ok = (r) => r?.status === 200;
// Script and style content is matched first, so a "<!--" inside a string isn't read as a comment.
const COMMENT_OR_CODE = /<(script|style)(?=[\s/>])([^>]*)>([\s\S]*?)<\/\1>|<!--(?:>|->|[\s\S]*?(?:-->|$))/gi;
// For reading tags: markup inside a comment or quoted in a script string isn't on the page.
// Blanked, not removed, so positions still match the original.
/** @type {(html: string) => string} */
const blankCommentsAndCode = (html) => html.replace(COMMENT_OR_CODE, (m) => " ".repeat(m.length));
/** @type {(id: string, label: string, critical: boolean, status: Status, evidence: string, fix?: string) => Check} */
const check = (id, label, critical, status, evidence, fix) => ({ id, label, critical, status, evidence, ...(fix && status !== "pass" && status !== "skip" ? { fix } : {}) });
/** @type {(n: number, one: string, many?: string) => string} */
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** @type {(bytes: number) => string} */
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

/**
 * @param {string} text the inside of an opening tag
 * @returns {Attrs} attribute names in lower case; a bare attribute has the value ""
 */
function attrs(text) {
  /** @type {Attrs} */
  const out = {};
  for (const m of text.matchAll(/([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    const key = m[1].toLowerCase();
    if (!(key in out)) out[key] = m[2] ?? m[3] ?? m[4] ?? "";
  }
  return out;
}

/**
 * @param {string} html
 * @param {string} name tag name
 * @returns {{ attrs: Attrs, index: number }[]} every opening tag on the page, outside comments and code
 */
function tags(html, name) {
  return [...blankCommentsAndCode(html).matchAll(new RegExp(`<${name}(?=[\\s/>])([^>]*)>`, "gi"))].map((m) => ({ attrs: attrs(m[1]), index: m.index }));
}

/**
 * @param {string} html
 * @param {"script" | "style"} name
 * @returns {{ attrs: Attrs, index: number, content: string }[]}
 */
function codeElements(html, name) {
  return [...html.matchAll(COMMENT_OR_CODE)].filter((m) => m[1]?.toLowerCase() === name).map((m) => ({ attrs: attrs(m[2]), index: m.index, content: m[3] }));
}

/** @type {(html: string) => number} where <head> ends */
const headEnd = (html) => {
  const at = blankCommentsAndCode(html).search(/<\/head\s*>|<body[\s>]/i);
  return at === -1 ? html.length : at;
};
/** @type {(a: Attrs) => boolean} a stylesheet the browser applies on a screen */
const isScreenStylesheet = (a) => {
  const rel = (a.rel ?? "").toLowerCase().split(/\s+/);
  return rel.includes("stylesheet") && !rel.includes("alternate") && !("disabled" in a) && Boolean(a.href) && (a.media ?? "").trim().toLowerCase() !== "print";
};

// ---------------------------------------------------------------------------
// 1 and 2: the viewport meta tag

/**
 * @param {string} html
 * @returns {Record<string, string> | null} the viewport settings, lower-cased, or null with no tag
 */
export function parseViewport(html) {
  const meta = tags(html, "meta").find((t) => (t.attrs.name ?? "").toLowerCase() === "viewport");
  if (!meta) return null;
  /** @type {Record<string, string>} */
  const out = {};
  for (const part of (meta.attrs.content ?? "").split(/[,;]/)) {
    const [key, value = ""] = part.split("=").map((s) => s.trim().toLowerCase());
    if (key) out[key] = value;
  }
  return out;
}

/** @type {(v: Record<string, string>) => string} */
const quoteViewport = (v) => `content="${Object.entries(v).map(([k, value]) => (value ? `${k}=${value}` : k)).join(", ")}"`;
const VIEWPORT_FIX = 'Add <meta name="viewport" content="width=device-width, initial-scale=1"> to the <head>.';

/**
 * @param {string} html
 * @returns {Check}
 */
export function checkViewport(html) {
  const label = "Viewport meta tag";
  const v = parseViewport(html);
  if (!v) return check("viewport", label, true, "fail", "No <meta name=\"viewport\"> tag: phones lay the page out at desktop width and shrink it.", VIEWPORT_FIX);
  if (v.width === "device-width") return check("viewport", label, true, "pass", quoteViewport(v));
  if (v.width) return check("viewport", label, true, "fail", `${quoteViewport(v)}: width=${v.width} fixes the layout width instead of following the device.`, VIEWPORT_FIX);
  return check("viewport", label, true, "warn", `${quoteViewport(v)}: no width=device-width.`, VIEWPORT_FIX);
}

/**
 * @param {string} html
 * @returns {Check}
 */
export function checkZoom(html) {
  const label = "Zoom is not blocked";
  const v = parseViewport(html);
  if (!v) return check("zoom", label, true, "skip", "No viewport meta tag to judge.");
  const max = parseFloat(v["maximum-scale"]);
  const blocked = [];
  if (["no", "0"].includes(v["user-scalable"])) blocked.push(`user-scalable=${v["user-scalable"]}`);
  if (max < ZOOM_MIN) blocked.push(`maximum-scale=${v["maximum-scale"]}`);
  const fix = "Remove user-scalable=no and the maximum-scale limit; keep width=device-width, initial-scale=1.";
  if (blocked.length) return check("zoom", label, true, "fail", `${quoteViewport(v)}: ${blocked.join(" and ")} stops people zooming to ${ZOOM_MIN * 100}% (WCAG 1.4.4).`, fix);
  if (max < ZOOM_GOOD) return check("zoom", label, true, "warn", `${quoteViewport(v)}: maximum-scale=${v["maximum-scale"]} allows ${ZOOM_MIN * 100}% but caps zoom below ${ZOOM_GOOD}x.`, fix);
  return check("zoom", label, true, "pass", `${quoteViewport(v)}: zoom is not restricted.`);
}

// ---------------------------------------------------------------------------
// 3 to 5: checks that need a rendered page

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * @param {unknown} json what the measurements file holds: { viewports: [...] }, an array, or one viewport
 * @returns {Viewport[]} sorted by width; lists a measurement left out are empty
 */
export function normaliseMeasurements(json) {
  const list = Array.isArray(json) ? json : isObject(json) && Array.isArray(json.viewports) ? json.viewports : [json];
  if (!list.length) throw new Error("The measurements file holds no viewport.");
  return list
    .map((raw, i) => {
      if (!isObject(raw) || typeof raw.width !== "number" || typeof raw.scrollWidth !== "number")
        throw new Error(`Measurement ${i + 1} needs a numeric width and scrollWidth (the output of measure.mjs).`);
      const text = isObject(raw.text) ? raw.text : {};
      return /** @type {Viewport} */ ({
        width: raw.width,
        scrollWidth: raw.scrollWidth,
        targetCount: typeof raw.targetCount === "number" ? raw.targetCount : 0,
        small: Array.isArray(raw.small) ? raw.small : [],
        overflowing: Array.isArray(raw.overflowing) ? raw.overflowing : [],
        text: { chars: Number(text.chars) || 0, charsUnder12: Number(text.charsUnder12) || 0, smallest: typeof text.smallest === "number" ? text.smallest : null },
        controlsUnder16: Array.isArray(raw.controlsUnder16) ? raw.controlsUnder16 : [],
      });
    })
    .sort((a, b) => a.width - b.width);
}

/** @type {(id: string, label: string, critical: boolean) => Check} */
const unchecked = (id, label, critical) => check(id, label, critical, "unchecked", "Not measured: this check needs the browser pass (measure.mjs at 320 and 375 px).");
/** @type {(viewports: Viewport[]) => string} */
const widths = (viewports) => `${viewports.map((v) => v.width).join(", ")} px`;
/** @type {(tag: string, name: string) => string} */
const named = (tag, name) => (name ? `${tag} "${name}"` : tag);

/**
 * @param {Viewport[] | null} viewports
 * @returns {Check}
 */
export function checkOverflow(viewports) {
  const label = "No horizontal overflow at 320 and 375 px";
  if (!viewports) return unchecked("overflow", label, true);
  // A pixel of slack: sub-pixel layout rounds up.
  const wide = viewports.filter((v) => v.scrollWidth > v.width + 1);
  if (wide.length) {
    const evidence = wide.map((v) => {
      const widest = v.overflowing.slice(0, 3).map((o) => `${named(o.tag, o.name)} (to ${o.right} px)`);
      return `${v.width} px wide viewport: content is ${v.scrollWidth} px wide (${Math.round((v.scrollWidth - v.width) * 10) / 10} px overflow)${widest.length ? `; widest: ${widest.join(", ")}` : ""}`;
    });
    return check("overflow", label, true, "fail", evidence.join(". "), "Let the widest element shrink or scroll on its own: max-width: 100% on media, overflow-x: auto on a wrapper around tables and code, flex-wrap or minmax(0, 1fr) on rows.");
  }
  if (viewports[0].width > REFLOW_WIDTH)
    return check("overflow", label, true, "warn", `No overflow at ${widths(viewports)}, but not measured at ${REFLOW_WIDTH} px (WCAG 1.4.10 Reflow).`, `Run the browser pass at ${REFLOW_WIDTH} px too.`);
  return check("overflow", label, true, "pass", `No horizontal overflow at ${widths(viewports)}.`);
}

/**
 * @param {Viewport[] | null} viewports
 * @returns {Check}
 */
export function checkTargets(viewports) {
  const label = "Touch targets are large enough";
  if (!viewports) return unchecked("targets", label, true);
  const total = Math.max(...viewports.map((v) => v.targetCount));
  if (!total) return check("targets", label, true, "skip", `No interactive elements found at ${widths(viewports)}.`);
  /** @type {Map<string, { text: string, side: number, spaced: boolean }>} */
  const seen = new Map();
  for (const v of viewports) {
    for (const t of v.small) {
      if (t.inline) continue; // a link in a sentence is exempt (WCAG 2.5.8, Inline)
      const text = `${named(t.tag, t.name)} ${t.width}×${t.height}`;
      // Unspaced at any width counts: the exception has to hold wherever the target is drawn.
      seen.set(text, { text, side: Math.min(t.width, t.height), spaced: Boolean(t.spaced) && (seen.get(text)?.spaced ?? true) });
    }
  }
  const small = [...seen.values()].sort((a, b) => a.side - b.side);
  // Under 24 px fails unless a 24 px circle on it clears every other target (WCAG 2.5.8, Spacing).
  const tiny = small.filter((t) => t.side < TARGET_MIN && !t.spaced);
  const spacedOnly = small.filter((t) => t.side < TARGET_MIN && t.spaced).length;
  /** @type {(list: { text: string }[]) => string} */
  const list = (items) => `${items.slice(0, 5).map((t) => t.text).join(", ")}${items.length > 5 ? `, +${items.length - 5} more` : ""}`;
  const fix = `Give each target at least ${TARGET_GOOD}×${TARGET_GOOD} CSS px with padding or min-width and min-height; an icon can stay small inside a larger hit area.`;
  if (tiny.length)
    return check("targets", label, true, "fail", `${count(tiny.length, "target")} of ${total} under ${TARGET_MIN}×${TARGET_MIN} CSS px and too close to another target (WCAG 2.5.8): ${list(tiny)}. Sizes in CSS px at ${widths(viewports)}.`, fix);
  if (small.length)
    return check("targets", label, true, "warn", `${spacedOnly ? `${count(spacedOnly, "target")} under ${TARGET_MIN} px, each with enough spacing to meet WCAG 2.5.8` : `No target under ${TARGET_MIN} px`}; ${count(small.length, "target")} of ${total} under ${TARGET_GOOD}×${TARGET_GOOD} CSS px (WCAG 2.5.5): ${list(small)}.`, fix);
  return check("targets", label, true, "pass", `All ${count(total, "target")} are at least ${TARGET_GOOD}×${TARGET_GOOD} CSS px, or inline links in text, at ${widths(viewports)}.`);
}

/**
 * @param {Viewport[] | null} viewports
 * @returns {Check}
 */
export function checkTextSize(viewports) {
  const label = "Text is legible without zooming";
  if (!viewports) return unchecked("text", label, false);
  const worst = viewports.reduce((a, b) => (b.text.charsUnder12 / (b.text.chars || 1) > a.text.charsUnder12 / (a.text.chars || 1) ? b : a));
  const share = worst.text.charsUnder12 / (worst.text.chars || 1);
  const percent = `${Math.round(share * 100)}%`;
  const controls = [...new Map(viewports.flatMap((v) => v.controlsUnder16).map((c) => [`${c.tag} ${c.name}`, c])).values()];
  const parts = [];
  if (worst.text.charsUnder12) parts.push(`${percent} of the text is under ${TEXT_MIN} px at ${worst.width} px (smallest ${worst.text.smallest} px)`);
  if (controls.length) parts.push(`${count(controls.length, "form control")} under ${CONTROL_TEXT_MIN} px, which makes Safari on iOS zoom on focus: ${controls.slice(0, 5).map((c) => `${named(c.tag, c.name)} ${c.size} px`).join(", ")}`);
  const fix = `Set body text to 16 px (1rem), keep small print at ${TEXT_MIN} px or more, and give inputs, selects and textareas font-size: ${CONTROL_TEXT_MIN}px or more.`;
  if (share >= SMALL_TEXT_SHARE) return check("text", label, false, "fail", `${parts.join("; ")}.`, fix);
  if (parts.length) return check("text", label, false, "warn", `${parts.join("; ")}.`, fix);
  return check("text", label, false, "pass", `No text under ${TEXT_MIN} px and no form control under ${CONTROL_TEXT_MIN} px at ${widths(viewports)}${worst.text.smallest ? ` (smallest ${worst.text.smallest} px)` : ""}.`);
}

// ---------------------------------------------------------------------------
// 6: form inputs

// What a field's name suggests it holds, and the keyboard that fits.
const FIELD_HINTS = [
  { words: /e-?mail/i, want: 'type="email"' },
  { words: /phone|mobile|\btel\b|^tel/i, want: 'type="tel"' },
  { words: /\burl\b|website/i, want: 'type="url"' },
  { words: /zip|postal|postcode|\botp\b|one-time|\bpin\b|cvc|cvv|card-?number|cc-number/i, want: 'inputmode="numeric"' },
];
const TYPED = ["email", "tel", "url", "number", "search", "password", "date", "time", "datetime-local", "month", "week"];
const NOT_TYPED_INTO = ["hidden", "submit", "button", "reset", "image", "checkbox", "radio", "file", "range", "color"];

/**
 * @param {string} html
 * @returns {Check}
 */
export function checkInputs(html) {
  const label = "Form inputs bring up the right keyboard";
  const inputs = tags(html, "input").map((t) => t.attrs).filter((a) => !NOT_TYPED_INTO.includes((a.type ?? "text").toLowerCase()));
  if (!inputs.length) return check("inputs", label, false, "skip", "No text inputs on the page.");
  const problems = [];
  for (const a of inputs) {
    const type = (a.type ?? "text").toLowerCase();
    const id = a.name || a.id || a.autocomplete || type;
    const hint = FIELD_HINTS.find((h) => h.words.test(`${a.name ?? ""} ${a.id ?? ""} ${a.autocomplete ?? ""}`));
    if (hint && !TYPED.includes(type) && !a.inputmode) problems.push(`"${id}" is type="${type}" (use ${hint.want})`);
    else if (["email", "tel"].includes(type) && !a.autocomplete) problems.push(`"${id}" has no autocomplete (WCAG 1.3.5)`);
  }
  if (problems.length)
    return check("inputs", label, false, "warn", `${problems.length} of ${count(inputs.length, "input")}: ${problems.slice(0, 6).join("; ")}.`, 'Use type="email", type="tel" or type="url", or inputmode="numeric" for codes, and add autocomplete (email, tel, postal-code, one-time-code) so phones show the right keyboard and can fill the field.');
  return check("inputs", label, false, "pass", `${count(inputs.length, "input")}, each with a fitting type or inputmode.`);
}

// ---------------------------------------------------------------------------
// 7: images

/**
 * @param {string} html
 * @returns {Check}
 */
export function checkImages(html) {
  const label = "Images are sized for small screens";
  const images = tags(html, "img");
  if (!images.length) return check("images", label, false, "skip", "No <img> on the page.");
  const blanked = blankCommentsAndCode(html);
  const pictures = [...blanked.matchAll(/<picture(?=[\s>])[\s\S]*?<\/picture\s*>/gi)].map((m) => [m.index, m.index + m[0].length]);
  const unsized = images.filter(({ attrs: a, index }) => !((a.width && a.height) || a.srcset || pictures.some(([from, to]) => index > from && index < to)));
  const lazy = images.filter((i) => (i.attrs.loading ?? "").toLowerCase() === "lazy").length;
  const tail = `${lazy} of ${images.length} lazy-loaded`;
  if (unsized.length) {
    const names = unsized.slice(0, 4).map((i) => (i.attrs.src ?? "(no src)").slice(0, 80));
    return check("images", label, false, "warn", `${unsized.length} of ${count(images.length, "image")} have no width and height and no srcset: ${names.join(", ")}${unsized.length > 4 ? `, +${unsized.length - 4} more` : ""}; ${tail}.`, "Give every <img> width and height attributes (the browser reserves the space), srcset and sizes for large images, and loading=\"lazy\" below the fold; add img { max-width: 100%; height: auto } in CSS.");
  }
  return check("images", label, false, "pass", `${count(images.length, "image")}, each with width and height, srcset or a <picture>; ${tail}.`);
}

// ---------------------------------------------------------------------------
// 8: responsive CSS

/**
 * @param {string} html
 * @param {string} base the page's URL
 * @returns {string[]} absolute URLs of the stylesheets a screen applies
 */
export function stylesheetUrls(html, base) {
  const urls = [];
  for (const { attrs: a } of tags(html, "link")) {
    if (!isScreenStylesheet(a)) continue;
    try {
      urls.push(new URL(a.href, base).href);
    } catch {
      // Not a URL: nothing to fetch.
    }
  }
  return urls;
}

/**
 * @param {string} css
 * @returns {string[]} the rules outside any at-rule block, selector and declarations
 */
function topLevelRules(css) {
  const rules = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}" && depth > 0 && --depth === 0) {
      rules.push(css.slice(start, i + 1));
      start = i + 1;
    }
  }
  return rules;
}

/**
 * @param {string[]} sheets the text of each stylesheet and <style> block
 * @returns {Check}
 */
export function checkResponsiveCss(sheets) {
  const label = "Responsive CSS";
  if (!sheets.length) return check("css", label, false, "skip", "No CSS could be read (no <style> block and no reachable stylesheet).");
  const css = sheets.join("\n").replace(/\/\*[\s\S]*?\*\//g, " ");
  const media = (css.match(/@media[^{]*\bwidth\b/gi) ?? []).length;
  const container = (css.match(/@container\b/gi) ?? []).length;
  // A page-level minimum wider than a phone forces sideways scrolling whatever else the CSS does.
  let floor = 0;
  for (const rule of topLevelRules(css)) {
    const m = rule.match(/^\s*(?:[^{@]*,)?\s*(?:html|body)\s*(?:,[^{]*)?\{([^}]*)\}/i);
    const px = m?.[1].match(/(?:^|;)\s*(?:min-)?width\s*:\s*(\d+(?:\.\d+)?)px/i);
    if (px) floor = Math.max(floor, Number(px[1]));
  }
  const found = `${count(sheets.length, "stylesheet")}: ${count(media, "width media query", "width media queries")}, ${count(container, "container query", "container queries")}`;
  if (floor > REFLOW_WIDTH)
    return check("css", label, false, "fail", `${found}; html or body is given a width of ${floor}px, wider than a ${REFLOW_WIDTH} px phone.`, "Remove the fixed width or min-width from html and body; set max-width on an inner wrapper instead.");
  if (!media && !container)
    return check("css", label, false, "warn", `${found}. The layout may still be fluid: the overflow check decides.`, "If the layout breaks on a phone, write the small-screen layout first and add @media (min-width: ...) or @container rules for wider screens.");
  return check("css", label, false, "pass", `${found}.`);
}

// ---------------------------------------------------------------------------
// 9: render-blocking resources and weight

/**
 * @param {string} html
 * @returns {{ scripts: string[], styles: string[] }} what blocks first paint in <head>, as written
 */
export function renderBlocking(html) {
  const end = headEnd(html);
  const scripts = codeElements(html, "script")
    // A nomodule script is a fallback for old browsers: current ones never fetch it.
    .filter((s) => s.index < end && s.attrs.src && !["async", "defer", "nomodule"].some((flag) => flag in s.attrs) && (s.attrs.type ?? "").toLowerCase() !== "module")
    .map((s) => s.attrs.src);
  const styles = tags(html, "link").filter((t) => t.index < end && isScreenStylesheet(t.attrs)).map((t) => t.attrs.href);
  return { scripts, styles };
}

/**
 * @param {string} html
 * @param {{ html: number, css: number, js: number }} bytes decoded sizes: the page, its stylesheets, its blocking scripts
 * @returns {Check}
 */
export function checkRenderBlocking(html, bytes) {
  const label = "Render-blocking resources and page weight";
  const { scripts, styles } = renderBlocking(html);
  const weight = `HTML ${kb(bytes.html)}, CSS ${kb(bytes.css)}, blocking JS ${kb(bytes.js)} (uncompressed)`;
  if (scripts.length)
    return check("weight", label, false, "warn", `${count(scripts.length, "render-blocking script")} in <head>: ${scripts.slice(0, 4).map((s) => s.slice(0, 80)).join(", ")}${scripts.length > 4 ? `, +${scripts.length - 4} more` : ""}; ${count(styles.length, "stylesheet")}. ${weight}.`, "Add defer (or async, or type=\"module\") to scripts in <head>, or move them to the end of <body>.");
  return check("weight", label, false, "pass", `No render-blocking script in <head>; ${count(styles.length, "stylesheet")}. ${weight}.`);
}

// ---------------------------------------------------------------------------
// 10: web app manifest (optional)

const DISPLAY_MODES = ["fullscreen", "standalone", "minimal-ui", "window-controls-overlay"];

/**
 * @param {string} html
 * @returns {string | null} the manifest's href as written
 */
export function manifestHref(html) {
  return tags(html, "link").find((t) => (t.attrs.rel ?? "").toLowerCase().split(/\s+/).includes("manifest") && t.attrs.href)?.attrs.href ?? null;
}

/**
 * @param {string} html
 * @param {MaybeFetched} r the manifest response
 * @returns {Check}
 */
export function checkManifest(html, r) {
  const label = "Web app manifest (optional)";
  if (!manifestHref(html)) return check("manifest", label, false, "skip", "No <link rel=\"manifest\">: the site is not set up to be installed. Not scored.");
  const fix = "Serve the manifest as JSON with name or short_name, start_url, display (standalone, fullscreen or minimal-ui) and icons at 192 and 512 px.";
  if (!ok(r) || isHtml(r)) return check("manifest", label, false, "fail", `The linked manifest does not load (HTTP ${r?.status ?? 0}${isHtml(r) ? ", HTML" : ""}).`, fix);
  /** @type {unknown} */
  let manifest;
  try {
    manifest = JSON.parse(r.body);
  } catch {
    manifest = null;
  }
  if (!isObject(manifest)) return check("manifest", label, false, "fail", "The linked manifest is not valid JSON.", fix);
  const sizes = (Array.isArray(manifest.icons) ? manifest.icons : []).flatMap((icon) => (isObject(icon) && typeof icon.sizes === "string" ? icon.sizes.toLowerCase().split(/\s+/) : []));
  const missing = [];
  if (!manifest.name && !manifest.short_name) missing.push("name or short_name");
  if (!manifest.start_url) missing.push("start_url");
  if (!DISPLAY_MODES.includes(String(manifest.display))) missing.push("display (standalone, fullscreen or minimal-ui)");
  for (const size of ["192x192", "512x512"]) if (!sizes.includes(size)) missing.push(`a ${size} icon`);
  const metas = tags(html, "meta").map((t) => (t.attrs.name ?? "").toLowerCase());
  const touchIcon = tags(html, "link").some((t) => /apple-touch-icon/i.test(t.attrs.rel ?? ""));
  const extras = `theme-color ${metas.includes("theme-color") ? "set" : "not set"}, apple-touch-icon ${touchIcon ? "set" : "not set"}`;
  if (missing.length) return check("manifest", label, false, "warn", `Missing for install (Chrome's criteria): ${missing.join(", ")}; ${extras}.`, fix);
  return check("manifest", label, false, "pass", `name, start_url, display and icons at 192 and 512 px are present; ${extras}.`);
}

// ---------------------------------------------------------------------------
// score and report

const WEIGHT = { pass: 1, warn: 0.5, fail: 0 };
const WORD = { pass: "PASS", warn: "WARN", fail: "FAIL", skip: "SKIP", unchecked: "NOT CHECKED" };
/** @typedef {{ earned: number, possible: number, percent: number, ok: boolean, unchecked: number }} Score */

/**
 * @param {Check[]} results
 * @returns {Score} `ok` when no critical check fails; `unchecked` counts critical checks that were not measured
 */
export function score(results) {
  let earned = 0;
  let possible = 0;
  for (const r of results) {
    if (r.status === "skip" || r.status === "unchecked") continue;
    const w = r.critical ? 2 : 1;
    possible += w;
    earned += w * WEIGHT[r.status];
  }
  return {
    earned,
    possible,
    percent: possible ? Math.round((earned / possible) * 100) : 0,
    ok: !results.some((r) => r.critical && r.status === "fail"),
    unchecked: results.filter((r) => r.critical && r.status === "unchecked").length,
  };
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
  const lines = [`Mobile-readiness audit: ${clean(site)}`, ""];
  for (const r of results) {
    lines.push(`[${WORD[r.status]}] ${r.label}${r.critical ? " (critical)" : ""}`);
    if (r.url) lines.push(`       ${clean(r.url)}`);
    lines.push(`       ${clean(r.evidence)}`);
    if (r.fix) lines.push(`       Fix: ${clean(r.fix)}`);
  }
  const failing = results.filter((r) => r.critical && r.status === "fail").length;
  const critical = [failing ? `${failing} failing` : "", s.unchecked ? `${s.unchecked} not checked` : ""].filter(Boolean).join(", ") || "all pass";
  lines.push("", `Score: ${s.earned}/${s.possible} (${s.percent}%) · critical: ${critical}`);
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// CLI

/** @typedef {{ url: string, json: boolean, measurements: string | null }} Args */

/**
 * @param {string[]} argv
 * @returns {Args}
 */
export function parseArgs(argv) {
  const usage = "Usage: node audit.mjs <url> [--json] [--measurements <file.json>]";
  /** @type {string | null} */
  let url = null;
  let json = false;
  /** @type {string | null} */
  let measurements = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") json = true;
    else if (a === "--measurements") {
      measurements = argv[++i] ?? null;
      if (!measurements) throw new Error(`--measurements needs a file. ${usage}`);
    } else if (a === "-h" || a === "--help") throw new Error(usage);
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
  return { url: parsed.href, json, measurements };
}

/** @typedef {Error & { cause?: { code?: string, message?: string } }} FetchError */

/**
 * A GET, retried with backoff and jitter on network errors and 429.
 * @param {string} url
 * @param {{ retries?: number, baseMs?: number }} [backoff]
 * @returns {Promise<Fetched>}
 */
export async function get(url, { retries = 2, baseMs = 300 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const res = await request(url);
    if ((res.status !== 0 && res.status !== 429) || attempt >= retries) return res;
    await new Promise((done) => setTimeout(done, baseMs * 2 ** attempt * (1 + Math.random())));
  }
}

/**
 * @param {string} url
 * @returns {Promise<Fetched>}
 */
async function request(url) {
  try {
    const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "user-agent": UA } });
    return { status: r.status, url: r.url || url, headers: Object.fromEntries(r.headers), body: await r.text() };
  } catch (e) {
    const err = /** @type {FetchError} */ (e);
    const reason = err.name === "TimeoutError" ? `timed out after ${TIMEOUT_MS / 1000}s` : (err.cause?.code ?? err.cause?.message ?? err.message);
    return { status: 0, url, headers: {}, body: "", error: reason };
  }
}

/** @type {(responses: Fetched[]) => number} */
const totalBytes = (responses) => responses.filter(ok).reduce((sum, r) => sum + Buffer.byteLength(r.body), 0);

/**
 * @param {string} pageUrl
 * @param {{ measurements?: Viewport[] | null }} [options]
 * @returns {Promise<Check[]>}
 */
export async function audit(pageUrl, { measurements = null } = {}) {
  const page = await get(pageUrl);
  if (page.status === 0) throw new Error(`Could not reach ${pageUrl}: ${page.error}`);
  if (page.status >= 400) throw new Error(`${pageUrl} returned HTTP ${page.status}`);
  const html = page.body;
  /** @type {(href: string) => string | null} */
  const resolve = (href) => {
    try {
      const u = new URL(href, page.url);
      return /^https?:$/.test(u.protocol) ? u.href : null;
    } catch {
      return null;
    }
  };
  const blocking = renderBlocking(html);
  const scriptUrls = blocking.scripts.map(resolve).filter((u) => u !== null).slice(0, MAX_RESOURCES);
  const manifestUrl = resolve(manifestHref(html) ?? "");
  const [sheets, scripts, manifest] = await Promise.all([
    Promise.all(stylesheetUrls(html, page.url).slice(0, MAX_RESOURCES).map((u) => get(u))),
    Promise.all(scriptUrls.map((u) => get(u))),
    manifestHref(html) && manifestUrl ? get(manifestUrl) : null,
  ]);
  const css = [...codeElements(html, "style").map((s) => s.content), ...sheets.filter((r) => ok(r) && !isHtml(r)).map((r) => r.body)].filter((text) => text.trim());
  const bytes = { html: Buffer.byteLength(html), css: totalBytes(sheets) + codeElements(html, "style").reduce((n, s) => n + Buffer.byteLength(s.content), 0), js: totalBytes(scripts) };

  /** @type {(c: Check, url?: string | null) => Check} */
  const at = (c, url = page.url) => (url ? { ...c, url } : c);
  return [
    at(checkViewport(html)),
    at(checkZoom(html)),
    at(checkOverflow(measurements)),
    at(checkTargets(measurements)),
    at(checkTextSize(measurements)),
    at(checkInputs(html)),
    at(checkImages(html)),
    at(checkResponsiveCss(css)),
    at(checkRenderBlocking(html, bytes)),
    at(checkManifest(html, manifest), manifestUrl ?? page.url),
  ];
}

async function main() {
  let args;
  /** @type {Viewport[] | null} */
  let measurements = null;
  try {
    args = parseArgs(process.argv.slice(2));
    if (args.measurements) measurements = normaliseMeasurements(JSON.parse(readFileSync(args.measurements, "utf8")));
  } catch (e) {
    console.error(/** @type {Error} */ (e).message);
    process.exit(2);
  }
  try {
    const results = await audit(args.url, { measurements });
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
