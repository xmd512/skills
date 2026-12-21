import { test } from "node:test";
import assert from "node:assert/strict";
import { measure, snippet } from "../measure.mjs";

// A minimal stand-in for the page: only what measure() reads.
function el(tag, { text = "", attrs = {}, rect = [0, 0, 100, 48], style = {}, children = [], parentText } = {}) {
  const [left, top, width, height] = rect;
  const node = {
    tagName: tag.toUpperCase(),
    attrs,
    style: { display: "block", visibility: "visible", fontSize: "16px", ...style },
    getAttribute: (name) => attrs[name] ?? null,
    getBoundingClientRect: () => ({ left, top, width, height, right: left + width, bottom: top + height }),
    childNodes: [...(text ? [{ nodeType: 3, textContent: text }] : []), ...children],
    textContent: text + children.map((c) => c.textContent).join(""),
    nodeType: 1,
    parentElement: null,
  };
  for (const child of children) child.parentElement = node;
  if (parentText) node.parentElement = { textContent: parentText };
  return node;
}
function win(width, elements, scrollWidth = width) {
  const is = (e, selector) => selector.split(",").some((s) => {
    const m = s.trim().match(/^([a-z]*)(?:\[([a-z]+)(?:=([a-z]+))?\])?/);
    if (s.includes(":not([type=hidden])") && e.attrs.type === "hidden") return false;
    return m && (!m[1] || e.tagName === m[1].toUpperCase()) && (!m[2] || (m[3] ? e.attrs[m[2]] === m[3] : m[2] in e.attrs));
  });
  return {
    innerWidth: width,
    getComputedStyle: (e) => e.style,
    document: {
      documentElement: { scrollWidth },
      body: { scrollWidth },
      querySelectorAll: (selector) => (selector === "body *" ? elements : elements.filter((e) => is(e, selector))),
    },
  };
}

test("reports the viewport, the content width and how many targets it saw", () => {
  const m = measure(win(375, [el("button", { text: "Go" }), el("p", { text: "Hello there" })], 412));
  assert.equal(m.width, 375);
  assert.equal(m.scrollWidth, 412);
  assert.equal(m.targetCount, 1);
  assert.deepEqual(m.small, []);
});

test("lists targets smaller than 44 px on a side, with a name and rounded size", () => {
  const m = measure(win(375, [
    el("button", { attrs: { "aria-label": "Close" }, rect: [0, 0, 20.04, 20] }),
    el("a", { text: "Pricing", attrs: { href: "/p" }, rect: [0, 0, 80, 30] }),
    el("button", { text: "Big", rect: [0, 0, 120, 48] }),
  ]));
  assert.deepEqual(m.small, [
    { tag: "button", name: "Close", width: 20, height: 20, inline: false, spaced: false },
    { tag: "a", name: "Pricing", width: 80, height: 30, inline: false, spaced: true },
  ]);
});

test("a link inside a sentence is marked inline; hidden elements are not targets", () => {
  const m = measure(win(375, [
    el("a", { text: "terms", attrs: { href: "/t" }, rect: [0, 0, 40, 18], style: { display: "inline" }, parentText: "Read the terms before you sign up." }),
    el("button", { text: "Gone", rect: [0, 0, 0, 0] }),
    el("button", { text: "Hidden", rect: [0, 0, 10, 10], style: { visibility: "hidden" } }),
    el("input", { attrs: { type: "hidden", name: "csrf" }, rect: [0, 0, 10, 10] }),
  ]));
  assert.equal(m.targetCount, 1);
  assert.equal(m.small[0].inline, true);
});

test("an undersized target is spaced when a 24 px circle on it touches no other target or circle", () => {
  const link = (text, left, top) => el("a", { text, attrs: { href: "/" }, rect: [left, top, 40, 20] });
  // Rows 32 px apart, centre to centre: the circles clear each other (WCAG 2.5.8, Spacing).
  assert.deepEqual(measure(win(375, [link("One", 0, 0), link("Two", 0, 32)])).small.map((t) => t.spaced), [true, true]);
  // Rows 22 px apart: the circles intersect.
  assert.deepEqual(measure(win(375, [link("One", 0, 0), link("Two", 0, 22)])).small.map((t) => t.spaced), [false, false]);
  // A full-size button 1 px below: the circle (2 px taller than the link on each side) reaches into it.
  const big = (top) => el("button", { text: "Buy", rect: [0, top, 200, 48] });
  assert.equal(measure(win(375, [link("One", 0, 0), big(21)])).small[0].spaced, false);
  assert.equal(measure(win(375, [link("One", 0, 0), big(24)])).small[0].spaced, true);
});

test("names the widest elements that stick out, only when the page overflows", () => {
  const table = el("table", { attrs: { "aria-label": "Plans" }, rect: [0, 0, 412, 200] });
  assert.deepEqual(measure(win(375, [table], 412)).overflowing, [{ tag: "table", name: "Plans", right: 412 }]);
  assert.deepEqual(measure(win(375, [table], 375)).overflowing, []);
});

test("counts text by size and lists form controls under 16 px", () => {
  const m = measure(win(375, [
    el("p", { text: "x".repeat(90) }),
    el("small", { text: "y".repeat(10), style: { fontSize: "11px" } }),
    el("input", { attrs: { name: "email" }, style: { fontSize: "14px" } }),
    el("select", { attrs: { name: "plan" } }),
  ]));
  assert.deepEqual(m.text, { chars: 100, charsUnder12: 10, smallest: 11 });
  assert.deepEqual(m.controlsUnder16, [{ tag: "input", name: "email", size: 14 }]);
});

test("the snippet is a self-contained expression that runs measure in the page", () => {
  const source = snippet();
  assert.match(source, /^\(function measure\(/);
  assert.match(source, /\)\(\)$/);
  assert.doesNotMatch(source, /import |require\(/);
  const run = new Function("window", "document", "getComputedStyle", `const globalThis = window; return ${source};`);
  const w = win(320, [el("button", { text: "Go" })]);
  assert.equal(run(w, w.document, w.getComputedStyle).width, 320);
});
