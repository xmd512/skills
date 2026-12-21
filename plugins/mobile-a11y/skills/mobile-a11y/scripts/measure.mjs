#!/usr/bin/env node
// Measures a rendered page for the mobile-readiness audit. `measure` runs inside
// the page (Playwright `page.evaluate(measure)`, or paste `snippet()` into a
// browser tool) once per viewport width; audit.mjs --measurements judges the
// result. It reads the DOM and changes nothing. No dependencies.
//
//   node measure.mjs        print the snippet to run in the page
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * @typedef {object} SmallTarget
 * @property {string} tag
 * @property {string} name accessible name or text, shortened
 * @property {number} width CSS px
 * @property {number} height CSS px
 * @property {boolean} inline a link inside a sentence (WCAG 2.5.8 exempts it)
 * @property {boolean} spaced under 24 px, but a 24 px circle centred on it touches no other target (WCAG 2.5.8, Spacing); true for larger targets
 */
/**
 * @typedef {object} Viewport
 * @property {number} width the viewport's width in CSS px
 * @property {number} scrollWidth the content's width in CSS px
 * @property {number} targetCount visible interactive elements
 * @property {SmallTarget[]} small targets under 44 px on a side
 * @property {{ tag: string, name: string, right: number }[]} overflowing widest elements past the right edge
 * @property {{ chars: number, charsUnder12: number, smallest: number | null }} text
 * @property {{ tag: string, name: string, size: number }[]} controlsUnder16 form controls with a font size under 16 px
 */

/**
 * Self-contained on purpose: it is serialised and run in the page, so it may
 * not use anything declared outside its own body.
 * @param {any} [win] the page's window; defaults to the global object
 * @returns {Viewport}
 */
export function measure(win = globalThis) {
  const doc = win.document;
  const width = win.innerWidth;
  const LIMIT = 100;
  /** @type {(n: number) => number} */
  const round = (n) => Math.round(n * 10) / 10;
  /** @type {(el: any) => string} */
  const name = (el) =>
    String(el.getAttribute("aria-label") || el.innerText || el.textContent || el.getAttribute("title") || el.getAttribute("alt") || el.getAttribute("placeholder") || el.getAttribute("name") || el.getAttribute("id") || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 40);
  /** @type {(el: any) => string} */
  const tag = (el) => String(el.tagName).toLowerCase();
  /** @type {(el: any) => { rect: any, style: any } | null} */
  const visible = (el) => {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const style = win.getComputedStyle(el);
    return style.display === "none" || style.visibility === "hidden" ? null : { rect, style };
  };

  const TARGETS = "a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=checkbox],[role=switch],[onclick]";
  /** @type {{ el: any, rect: any, style: any }[]} */
  const targets = [];
  for (const el of doc.querySelectorAll(TARGETS)) {
    const seen = visible(el);
    if (seen) targets.push({ el, rect: seen.rect, style: seen.style });
  }
  const targetCount = targets.length;
  /** @type {(rect: any) => boolean} */
  const undersized = (rect) => rect.width < 24 || rect.height < 24;
  /** @type {(rect: any) => { x: number, y: number }} */
  const centre = (rect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
  // WCAG 2.5.8, Spacing: a 24 px circle on each undersized target may not reach another target, or another such circle.
  /** @type {(t: { el: any, rect: any }) => boolean} */
  const spaced = (t) => {
    const c = centre(t.rect);
    return targets.every((other) => {
      if (other === t) return true;
      if (undersized(other.rect)) {
        const o = centre(other.rect);
        return Math.hypot(c.x - o.x, c.y - o.y) >= 24;
      }
      const dx = Math.max(other.rect.left - c.x, 0, c.x - other.rect.right);
      const dy = Math.max(other.rect.top - c.y, 0, c.y - other.rect.bottom);
      return Math.hypot(dx, dy) >= 12;
    });
  };
  /** @type {SmallTarget[]} */
  const small = [];
  for (const t of targets) {
    if (t.rect.width >= 44 && t.rect.height >= 44) continue;
    if (small.length >= LIMIT) break;
    const around = t.el.parentElement ? String(t.el.parentElement.textContent || "").trim().length : 0;
    const inline = tag(t.el) === "a" && t.style.display === "inline" && around > String(t.el.textContent || "").trim().length;
    small.push({ tag: tag(t.el), name: name(t.el), width: round(t.rect.width), height: round(t.rect.height), inline, spaced: !undersized(t.rect) || spaced(t) });
  }

  const scrollWidth = Math.max(doc.documentElement.scrollWidth, doc.body ? doc.body.scrollWidth : 0);
  const all = Array.from(doc.querySelectorAll("body *"));
  /** @type {{ tag: string, name: string, right: number }[]} */
  let overflowing = [];
  if (scrollWidth > width + 1) {
    overflowing = all
      .map((el) => ({ el, seen: visible(el) }))
      .filter((x) => x.seen && x.seen.rect.right > width + 1)
      .map((x) => ({ tag: tag(x.el), name: name(x.el), right: round(/** @type {{ rect: any }} */ (x.seen).rect.right) }))
      .sort((a, b) => b.right - a.right)
      .slice(0, 5);
  }

  let chars = 0;
  let charsUnder12 = 0;
  /** @type {number | null} */
  let smallest = null;
  for (const el of all) {
    if (/^(script|style|noscript|template)$/.test(tag(el))) continue;
    let own = 0;
    for (const node of el.childNodes) if (node.nodeType === 3) own += String(node.textContent || "").trim().length;
    if (!own) continue;
    const seen = visible(el);
    if (!seen) continue;
    const size = parseFloat(seen.style.fontSize);
    if (!(size > 0)) continue;
    chars += own;
    if (size < 12) charsUnder12 += own;
    if (smallest === null || size < smallest) smallest = round(size);
  }

  /** @type {{ tag: string, name: string, size: number }[]} */
  const controlsUnder16 = [];
  for (const el of doc.querySelectorAll("input:not([type=hidden]),select,textarea")) {
    const seen = visible(el);
    if (!seen) continue;
    const size = parseFloat(seen.style.fontSize);
    if (size < 16 && controlsUnder16.length < LIMIT) controlsUnder16.push({ tag: tag(el), name: name(el), size: round(size) });
  }

  return { width, scrollWidth, targetCount, small, overflowing, text: { chars, charsUnder12, smallest }, controlsUnder16 };
}

/**
 * The same function as one expression, for a browser tool that evaluates a string.
 * @returns {string}
 */
export function snippet() {
  return `(${measure.toString()})()`;
}

const invokedDirectly = () => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
};
if (process.argv[1] && invokedDirectly()) console.log(snippet());
