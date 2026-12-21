# Checks, rules and fixes

Each check: what to read, how to judge it, the source of any threshold, and the fix. `scripts/audit.mjs` implements all of them; use this file when judging pasted content by hand. Recipes for the fixes are in [fixes.md](fixes.md).

Ignore anything inside HTML comments, and markup quoted inside a `<script>` string: it is not on the page.

## 1. Viewport meta tag (critical)
- Read `<meta name="viewport" content="...">` (attribute order, case and `,` or `;` separators vary).
- PASS: `width=device-width`. FAIL: no tag (phones lay the page out at a desktop width and shrink it), or a fixed `width=<number>`. WARN: a tag with no `width`.
- Fix: `<meta name="viewport" content="width=device-width, initial-scale=1">`.

## 2. Zoom is not blocked (critical)
- Same tag. FAIL: `user-scalable=no` (or `0`), or `maximum-scale` under 2. WARN: `maximum-scale` from 2 to under 5. PASS otherwise. No viewport tag → skipped (check 1 already fails).
- Sources: WCAG 2.2 SC 1.4.4 Resize Text (AA) asks that text can be resized to 200% (https://www.w3.org/TR/WCAG22/#resize-text). The axe rule `meta-viewport` fails `user-scalable="no"` and a `maximum-scale` under 2 (https://dequeuniversity.com/rules/axe/4.10/meta-viewport); `meta-viewport-large` treats 5x as best practice (https://dequeuniversity.com/rules/axe/4.10/meta-viewport-large).
- Fix: remove both settings. If zoom was blocked to stop iOS zooming on input focus, fix check 5 instead.

## 3. No horizontal overflow at 320 and 375 px (critical, browser)
- Measure: at each width, the larger `scrollWidth` of `<html>` and `<body>` against `window.innerWidth`.
- FAIL: content more than 1 px wider than the viewport at any measured width; name the widest elements past the right edge. WARN: no overflow, but nothing was measured at 320 px or narrower. PASS otherwise.
- Source: WCAG 2.2 SC 1.4.10 Reflow (AA): content reflows without two-dimensional scrolling at a width equivalent to 320 CSS px, except parts that need a two-dimensional layout such as data tables and maps (https://www.w3.org/TR/WCAG22/#reflow). A table or code block that scrolls inside its own container is fine; one that widens the page is not.
- 375 px is not from a standard: it is a common phone width, measured so a layout tuned only for 320 is caught.

## 4. Touch targets (critical, browser)
- Measure: the bounding box, in CSS px, of each visible link, button, form control, `summary` and element with an interactive role or a click handler.
- FAIL: a target under 24 px wide or high, unless an exception applies. WARN: none failing, but targets under 44×44. PASS: every target is at least 44×44 or exempt.
- Exceptions the measurement applies: **Inline** (a link inside a sentence) and **Spacing** (a 24 px circle centred on the undersized target touches no other target, and no other undersized target's circle). A spaced target is reported as WARN, not FAIL.
- Exceptions it cannot see, so check by hand before reporting a FAIL: an equivalent control elsewhere on the page, a browser-default control you did not style, and a size that is essential.
- Sources: WCAG 2.2 SC 2.5.8 Target Size (Minimum), AA, 24 by 24 CSS px (https://www.w3.org/TR/WCAG22/#target-size-minimum); SC 2.5.5 Target Size (Enhanced), AAA, 44 by 44 CSS px (https://www.w3.org/TR/WCAG22/#target-size-enhanced).

## 5. Text is legible without zooming (browser)
- Measure: the computed font size of every element that holds text, weighted by character count, and of every visible `input`, `select` and `textarea`.
- FAIL: 40% or more of the text is under 12 px. WARN: any text under 12 px, or any form control under 16 px. PASS otherwise.
- Sources: the 12 px and 40% figures are those of Lighthouse's `font-size` audit (https://developer.chrome.com/docs/lighthouse/seo/font-size), which was removed in Lighthouse 13; they are used here as a rule of thumb, not a standard. The 16 px figure for form controls is observed behaviour of Safari on iOS, which zooms the page when a focused control's font size is smaller; it is not in a specification, so it is a WARN.

## 6. Form inputs (HTML)
- Read each `<input>` people type into (not hidden, checkbox, radio, file, button types).
- WARN: a `type="text"` (or untyped) field whose `name`, `id` or `autocomplete` says email, phone, URL, postcode, one-time code or card number, with no `inputmode`; or a `type="email"` or `type="tel"` field with no `autocomplete`. PASS otherwise. No such inputs → skipped.
- Source for `autocomplete`: WCAG 2.2 SC 1.3.5 Identify Input Purpose (AA) (https://www.w3.org/TR/WCAG22/#identify-input-purpose). The keyboard a `type` or `inputmode` brings up is browser behaviour.
- Guessing from a field's name can be wrong: quote the field and let the user decide.

## 7. Images (HTML)
- Read each `<img>`. Sized = `width` and `height` attributes, or `srcset`, or inside a `<picture>`.
- PASS: all sized. WARN: any unsized (the page jumps as they load, and one fixed file is sent to every screen). No images → skipped. Report how many use `loading="lazy"`; do not judge it (images at the top of the page should not be lazy).

## 8. Responsive CSS (CSS)
- Read every `<style>` block and linked stylesheet a screen applies (not `media="print"`, not disabled; the script reads up to 10).
- FAIL: a top-level rule gives `html` or `body` a `width` or `min-width` over 320 px. WARN: no `@media` query on width and no `@container` query at all (the layout may still be fluid; check 3 decides). PASS otherwise. No readable CSS → skipped.
- This is a signal, not proof: CSS-in-JS and utility frameworks can be responsive in ways a text scan misses, and queries can exist and still break. Check 3 is the proof.

## 9. Render-blocking resources and page weight (HTML)
- A script blocks first paint when it is in `<head>` with a `src` and without `async`, `defer`, `type="module"` or `nomodule`. Stylesheets in `<head>` that apply to screens are counted and reported.
- WARN: any render-blocking script in `<head>`. PASS: none. The evidence gives the size of the HTML, the stylesheets and the blocking scripts, **uncompressed**; transfer sizes are smaller. No byte threshold is applied, because none is sourced.
- Source: Lighthouse's definition of a render-blocking resource (https://developer.chrome.com/docs/lighthouse/performance/render-blocking-resources).

## 10. Web app manifest (optional)
- No `<link rel="manifest">` → skipped, not scored: most sites do not need to be installable.
- FAIL: the linked file does not load, is HTML, or is not JSON. WARN: it lacks any of `name` or `short_name`, `start_url`, `display` (`fullscreen`, `standalone`, `minimal-ui` or `window-controls-overlay`), a 192 px icon, a 512 px icon. PASS otherwise. The evidence notes whether `theme-color` and `apple-touch-icon` are set; neither changes the status.
- Source: Chrome's install criteria (https://web.dev/articles/install-criteria), which also need HTTPS.

## Judgment notes (not scored)
Report these as notes after the checklist when you can see them in the code or the rendered page:
- **Hover-only controls:** a menu or tooltip that opens only on `:hover` has no touch equivalent.
- **Fixed and sticky bars:** a header, cookie banner or chat button that covers content or controls on a short screen.
- **Safe areas:** with `viewport-fit=cover`, content needs `env(safe-area-inset-*)` padding to clear the notch and the home indicator.
- **`100vh`:** on phones it is taller than the visible area while the browser toolbar shows; `100dvh` or `min-height` avoids cut-off content.

## The measurements file
`--measurements` takes JSON: `{"viewports": [...]}`, a bare array, or one viewport. Each viewport is what `measure` returns:

```json
{"width": 375, "scrollWidth": 375, "targetCount": 12,
 "small": [{"tag": "button", "name": "Close", "width": 20, "height": 20, "inline": false, "spaced": false}],
 "overflowing": [], "text": {"chars": 1840, "charsUnder12": 0, "smallest": 14}, "controlsUnder16": []}
```

`small` lists only targets under 44 px on a side; `overflowing` is filled only when the page overflows. Sizes are CSS px at that viewport.

## Scoring
Critical weight 2, others 1. PASS = 1×, WARN = 0.5×, FAIL = 0; SKIP and NOT CHECKED are excluded from both sides. `Score: earned/possible (percent) · critical: <n> failing, <n> not checked` (or `all pass`). Mobile-ready = no critical FAIL and no critical NOT CHECKED. The script exits 0 when no critical check fails, so read the score line, not only the exit code, when checks were not measured.
