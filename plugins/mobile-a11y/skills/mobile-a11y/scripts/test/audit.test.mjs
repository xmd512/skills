import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkImages,
  checkInputs,
  checkManifest,
  checkOverflow,
  checkRenderBlocking,
  checkResponsiveCss,
  checkTargets,
  checkTextSize,
  checkViewport,
  checkZoom,
  normaliseMeasurements,
  parseArgs,
  parseViewport,
  renderBlocking,
  report,
  score,
  stylesheetUrls,
} from "../audit.mjs";

const page = (head = "", body = "") => `<!doctype html><html><head>${head}</head><body>${body}</body></html>`;
const VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1">';
const vp = (over = {}) => ({ width: 375, scrollWidth: 375, targetCount: 4, small: [], overflowing: [], text: { chars: 1000, charsUnder12: 0, smallest: 16 }, controlsUnder16: [], ...over });
const res = (body, { status = 200, type = "application/manifest+json" } = {}) => ({ status, url: "https://e.com/m.webmanifest", headers: { "content-type": type }, body });

// viewport -------------------------------------------------------------------

test("parses the viewport meta tag whatever the attribute order, quoting or separators", () => {
  assert.deepEqual(parseViewport(page("<meta content='width=device-width;initial-scale=1' name=viewport>")), { width: "device-width", "initial-scale": "1" });
  assert.deepEqual(parseViewport(page('<META NAME="Viewport" CONTENT="Width=Device-Width, User-Scalable=NO">')), { width: "device-width", "user-scalable": "no" });
  assert.equal(parseViewport(page()), null);
});

test("a viewport tag inside a comment or a script string is not on the page", () => {
  assert.equal(parseViewport(page(`<!-- ${VIEWPORT} --><script>const s = '${VIEWPORT}';</script>`)), null);
});

test("viewport: device-width passes, a missing tag or a fixed width fails", () => {
  assert.equal(checkViewport(page(VIEWPORT)).status, "pass");
  const missing = checkViewport(page());
  assert.equal(missing.status, "fail");
  assert.equal(missing.critical, true);
  assert.ok(missing.fix);
  const fixed = checkViewport(page('<meta name="viewport" content="width=1024">'));
  assert.equal(fixed.status, "fail");
  assert.match(fixed.evidence, /width=1024/);
  assert.equal(checkViewport(page('<meta name="viewport" content="initial-scale=1">')).status, "warn");
});

test("zoom: user-scalable=no or 0 and maximum-scale under 2 fail; under 5 warns", () => {
  for (const content of ["width=device-width, user-scalable=no", "width=device-width, user-scalable=0", "width=device-width, maximum-scale=1", "width=device-width, maximum-scale=1.5"]) {
    const c = checkZoom(page(`<meta name="viewport" content="${content}">`));
    assert.equal(c.status, "fail", content);
    assert.equal(c.critical, true);
    assert.match(c.evidence, /user-scalable|maximum-scale/);
  }
  assert.equal(checkZoom(page('<meta name="viewport" content="width=device-width, maximum-scale=3">')).status, "warn");
  assert.equal(checkZoom(page('<meta name="viewport" content="width=device-width, maximum-scale=5, user-scalable=yes">')).status, "pass");
  assert.equal(checkZoom(page(VIEWPORT)).status, "pass");
});

test("zoom: with no viewport tag there is nothing to judge", () => {
  assert.equal(checkZoom(page()).status, "skip");
});

// measured checks -----------------------------------------------------------

test("measurements are accepted as an object with viewports, an array or one viewport", () => {
  assert.equal(normaliseMeasurements({ viewports: [vp(), vp({ width: 320, scrollWidth: 320 })] }).length, 2);
  assert.equal(normaliseMeasurements([vp()]).length, 1);
  assert.equal(normaliseMeasurements(vp()).length, 1);
  assert.deepEqual(normaliseMeasurements({ viewports: [vp({ width: 375 }), vp({ width: 320, scrollWidth: 320 })] }).map((v) => v.width), [320, 375]);
});

test("measurements that are not viewports are refused with the reason", () => {
  assert.throws(() => normaliseMeasurements({ nope: 1 }), /width/);
  assert.throws(() => normaliseMeasurements([{ width: "375" }]), /width/);
  assert.throws(() => normaliseMeasurements([]), /no viewport/i);
});

test("without measurements the three browser checks are not checked, never guessed", () => {
  for (const c of [checkOverflow(null), checkTargets(null), checkTextSize(null)]) {
    assert.equal(c.status, "unchecked");
    assert.match(c.evidence, /browser/i);
  }
});

test("overflow: content wider than the viewport fails with the numbers and the element", () => {
  const c = checkOverflow([vp({ width: 320, scrollWidth: 320 }), vp({ scrollWidth: 412, overflowing: [{ tag: "table", name: "Plans", right: 412 }] })]);
  assert.equal(c.status, "fail");
  assert.equal(c.critical, true);
  assert.match(c.evidence, /375 px.*412 px.*37 px/);
  assert.match(c.evidence, /table/);
  assert.doesNotMatch(c.evidence, /320 px wide viewport: content is/);
});

test("overflow: a sub-pixel difference passes; not measuring at 320 px only warns", () => {
  assert.equal(checkOverflow([vp({ width: 320, scrollWidth: 321 }), vp()]).status, "pass");
  const c = checkOverflow([vp()]);
  assert.equal(c.status, "warn");
  assert.match(c.evidence, /320/);
});

test("touch targets: under 24 px fails, under 44 px warns, inline links are exempt", () => {
  const tiny = { tag: "button", name: "Close", width: 20, height: 20, inline: false, spaced: false };
  const fail = checkTargets([vp({ small: [tiny] })]);
  assert.equal(fail.status, "fail");
  assert.match(fail.evidence, /Close.*20.*20/);
  assert.equal(checkTargets([vp({ small: [{ ...tiny, width: 30, height: 30 }] })]).status, "warn");
  assert.equal(checkTargets([vp({ small: [{ ...tiny, tag: "a", inline: true }] })]).status, "pass");
  assert.equal(checkTargets([vp()]).status, "pass");
  assert.equal(checkTargets([vp({ small: [{ ...tiny, width: 200, height: 22 }] })]).status, "fail", "one short side is enough");
});

test("touch targets: an undersized target with enough spacing meets 2.5.8, so it only warns", () => {
  const c = checkTargets([vp({ small: [{ tag: "a", name: "FAQ", width: 26, height: 20, inline: false, spaced: true }] })]);
  assert.equal(c.status, "warn");
  assert.match(c.evidence, /spac/i);
  assert.match(c.evidence, /FAQ/);
});

test("touch targets: a page with no targets is skipped, not passed", () => {
  assert.equal(checkTargets([vp({ targetCount: 0 })]).status, "skip");
});

test("text size: 40% or more of the text under 12 px fails; a form control under 16 px warns", () => {
  assert.equal(checkTextSize([vp({ text: { chars: 1000, charsUnder12: 400, smallest: 10 } })]).status, "fail");
  assert.equal(checkTextSize([vp({ text: { chars: 1000, charsUnder12: 399, smallest: 10 } })]).status, "warn");
  const c = checkTextSize([vp({ controlsUnder16: [{ tag: "input", name: "email", size: 14 }] })]);
  assert.equal(c.status, "warn");
  assert.match(c.evidence, /email.*14/);
  assert.equal(checkTextSize([vp()]).status, "pass");
  assert.equal(checkTextSize([vp()]).critical, false);
});

// script checks -------------------------------------------------------------

test("inputs: a text field that asks for an email, phone or number is flagged by name", () => {
  const c = checkInputs(page("", '<input name="email" type="text"><input id="phone"><input type="text" name="first"><input type="email" autocomplete="email">'));
  assert.equal(c.status, "warn");
  assert.match(c.evidence, /email/);
  assert.match(c.evidence, /phone/);
  assert.doesNotMatch(c.evidence, /first/);
});

test("inputs: the right type or an inputmode passes; no inputs is skipped", () => {
  assert.equal(checkInputs(page("", '<input type="email" name="email" autocomplete="email"><input name="zip" inputmode="numeric" autocomplete="postal-code"><input type="hidden" name="phone">')).status, "pass");
  assert.equal(checkInputs(page("", "<p>No form</p>")).status, "skip");
});

test("inputs: an email or tel field without autocomplete warns", () => {
  const c = checkInputs(page("", '<input type="tel" name="mobile">'));
  assert.equal(c.status, "warn");
  assert.match(c.evidence, /autocomplete/);
});

test("images: width and height, srcset or a picture parent count as sized", () => {
  assert.equal(checkImages(page("", '<img src=a.jpg width=10 height=10><img src=b.jpg srcset="b.jpg 1x, b2.jpg 2x"><picture><source srcset=c.webp><img src=c.jpg></picture>')).status, "pass");
  const c = checkImages(page("", '<img src="a.jpg" width="10" height="10"><img src="/big.png">'));
  assert.equal(c.status, "warn");
  assert.match(c.evidence, /1 of 2/);
  assert.match(c.evidence, /big\.png/);
  assert.equal(checkImages(page("", "<p>none</p>")).status, "skip");
});

test("stylesheets: linked sheets are found; print and disabled ones are left out", () => {
  const html = page('<link rel="stylesheet" href="/a.css"><link href="b.css" rel="preload stylesheet"><link rel="stylesheet" media="print" href="/p.css"><link rel="alternate stylesheet" href="/alt.css" disabled><link rel="icon" href="/i.png">');
  assert.deepEqual(stylesheetUrls(html, "https://e.com/x/"), ["https://e.com/a.css", "https://e.com/x/b.css"]);
});

test("responsive CSS: a width query or container query passes; none warns; a wide body min-width fails", () => {
  assert.equal(checkResponsiveCss(["a{color:red}@media (min-width: 768px){a{color:blue}}"]).status, "pass");
  assert.equal(checkResponsiveCss(["@container card (width > 400px){a{color:blue}}"]).status, "pass");
  assert.equal(checkResponsiveCss(["@media (width >= 40rem){a{}}"]).status, "pass");
  const none = checkResponsiveCss(["a{color:red}@media print{a{display:none}}"]);
  assert.equal(none.status, "warn");
  const wide = checkResponsiveCss(["body{min-width:1024px}@media (min-width:768px){a{}}"]);
  assert.equal(wide.status, "fail");
  assert.match(wide.evidence, /1024/);
  assert.equal(checkResponsiveCss(["body{min-width:320px}@media (min-width:768px){a{}}"]).status, "pass");
  assert.equal(checkResponsiveCss([]).status, "skip");
});

test("render-blocking: head scripts without async, defer or module, and screen stylesheets", () => {
  const html = page('<script src="/a.js"></script><script src="/b.js" defer></script><script async src="/c.js"></script><script type="module" src="/d.js"></script><script>inline()</script><link rel="stylesheet" href="/s.css"><link rel="stylesheet" href="/p.css" media="print">', '<script src="/body.js"></script>');
  assert.deepEqual(renderBlocking(html), { scripts: ["/a.js"], styles: ["/s.css"] });
});

test("render-blocking: a nomodule script is skipped by every current browser, so it doesn't block", () => {
  assert.deepEqual(renderBlocking(page('<script src="/polyfills.js" noModule=""></script>')).scripts, []);
});

test("render-blocking: a blocking script warns and names it; the bytes are reported", () => {
  const html = page('<script src="/a.js"></script><link rel="stylesheet" href="/s.css">');
  const c = checkRenderBlocking(html, { html: 2048, css: 4096, js: 10240 });
  assert.equal(c.status, "warn");
  assert.match(c.evidence, /a\.js/);
  assert.match(c.evidence, /2\.0 KB/);
  assert.match(c.evidence, /uncompressed/);
  assert.equal(checkRenderBlocking(page('<script src="/a.js" defer></script>'), { html: 100, css: 0, js: 0 }).status, "pass");
});

test("manifest: absent is skipped; HTML or bad JSON fails; missing install fields warn", () => {
  assert.equal(checkManifest(page(), null).status, "skip");
  const linked = page('<link rel="manifest" href="/m.webmanifest"><meta name="theme-color" content="#000">');
  assert.equal(checkManifest(linked, res("<!doctype html><html></html>", { type: "text/html" })).status, "fail");
  assert.equal(checkManifest(linked, res("{nope")).status, "fail");
  assert.equal(checkManifest(linked, res("", { status: 404 })).status, "fail");
  const partial = checkManifest(linked, res(JSON.stringify({ name: "E", icons: [{ src: "/i.png", sizes: "192x192" }] })));
  assert.equal(partial.status, "warn");
  assert.match(partial.evidence, /512/);
  assert.match(partial.evidence, /start_url/);
  assert.match(partial.evidence, /display/);
  const full = JSON.stringify({ short_name: "E", start_url: "/", display: "standalone", icons: [{ src: "/a.png", sizes: "192x192" }, { src: "/b.png", sizes: "256x256 512x512" }] });
  assert.equal(checkManifest(linked, res(full)).status, "pass");
  assert.equal(checkManifest(linked, res(full)).critical, false);
});

// score, report, args -------------------------------------------------------

const c = (status, critical = false) => ({ id: "x", label: "X", critical, status, evidence: "e" });

test("score: critical weighs 2, warn is half, skipped and unchecked are left out", () => {
  const s = score([c("pass", true), c("warn", true), c("fail"), c("skip"), c("unchecked", true)]);
  assert.deepEqual({ earned: s.earned, possible: s.possible, percent: s.percent }, { earned: 3, possible: 5, percent: 60 });
  assert.equal(s.ok, true);
  assert.equal(s.unchecked, 1);
  assert.equal(score([c("fail", true)]).ok, false);
});

test("report: status words, the fix, and a score line that counts unchecked critical checks", () => {
  const text = report("https://e.com/", [
    { ...c("fail", true), label: "Zoom", url: "https://e.com/", evidence: "user-scalable=no", fix: "Remove it" },
    { ...c("unchecked", true), label: "Overflow" },
    c("pass"),
  ]);
  assert.match(text, /^Mobile-readiness audit: https:\/\/e\.com\//);
  assert.match(text, /\[FAIL\] Zoom \(critical\)\n\s+https:\/\/e\.com\/\n\s+user-scalable=no\n\s+Fix: Remove it/);
  assert.match(text, /\[NOT CHECKED\] Overflow \(critical\)/);
  assert.match(text, /Score: 1\/3 \(33%\) · critical: 1 failing, 1 not checked$/);
});

test("report: evidence from the audited site can't forge lines or carry escape codes", () => {
  const text = report("https://e.com/", [{ ...c("warn"), evidence: "a\n[PASS] forged\u001b[31m" }]);
  assert.doesNotMatch(text, /\n\[PASS\] forged/);
  assert.doesNotMatch(text, /\u001b/);
});

test("args: url, --json and --measurements; a bare host gets https", () => {
  assert.deepEqual(parseArgs(["example.com", "--json", "--measurements", "m.json"]), { url: "https://example.com/", json: true, measurements: "m.json" });
  assert.equal(parseArgs(["localhost:3000"]).url, "http://localhost:3000/");
  assert.throws(() => parseArgs([]), /Usage/);
  assert.throws(() => parseArgs(["e.com", "--nope"]), /Unknown option/);
  assert.throws(() => parseArgs(["e.com", "--measurements"]), /needs a file/);
  assert.throws(() => parseArgs(["ftp://e.com"]), /http/);
});
