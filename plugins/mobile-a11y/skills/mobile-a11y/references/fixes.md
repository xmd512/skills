# Fixes

One recipe per check. Reuse the project's own breakpoints, spacing tokens and components before adding anything. Write the small-screen layout first and add to it for wider screens.

## Acceptance tests

Write these first and watch them fail. Use the runner the repo already has; the examples use Playwright because it is the common case, so ask before adding it to a repo that has no browser tests.

```ts
import { expect, test } from "@playwright/test";

const WIDTHS = [320, 375];
const PAGES = ["/"]; // add the key templates: a form, a long article, a table

for (const width of WIDTHS) {
  for (const path of PAGES) {
    test(`${path} does not scroll sideways at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    });

    test(`${path} has no touch target under 24 px at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button]")]
          .map((el) => ({ el, box: el.getBoundingClientRect() }))
          .filter(({ el, box }) => box.width > 0 && box.height > 0 && getComputedStyle(el).display !== "inline" && (box.width < 24 || box.height < 24))
          .map(({ el, box }) => `${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}" ${box.width}x${box.height}`),
      );
      expect(small).toEqual([]);
    });
  }
}
```

That target test is stricter than WCAG 2.5.8: it has no spacing exception. To keep the exact rule, import `measure` from this skill's `scripts/measure.mjs`, run `page.evaluate(measure)` and assert that no entry in `small` has `inline: false` and `spaced: false` with a side under 24.

A request-level test (no browser) for checks 1 and 2:

```ts
test("the page sets the viewport and leaves zoom alone", async ({ request }) => {
  const html = await (await request.get("/")).text();
  const viewport = html.match(/<meta[^>]+name=["']viewport["'][^>]*>/i)?.[0] ?? "";
  expect(viewport).toMatch(/width=device-width/);
  expect(viewport).not.toMatch(/user-scalable\s*=\s*(no|0)|maximum-scale/);
});
```

## 1 and 2. Viewport and zoom
```html
<meta name="viewport" content="width=device-width, initial-scale=1">
```
In a framework, set it where the framework expects it (Next.js App Router: `export const viewport = { width: "device-width", initialScale: 1 }` in the root layout) and delete any `maximumScale` or `userScalable` setting.

## 3. Horizontal overflow
Find the element first: the audit names the widest ones. Then fix that element, not the page.

| Cause | Fix |
| --- | --- |
| Image, video or iframe wider than the screen | `max-width: 100%; height: auto` |
| Table | wrap it: `<div style="overflow-x: auto">`, so the table scrolls and the page does not |
| Code block or long URL | `overflow-x: auto` on `pre`; `overflow-wrap: anywhere` on prose |
| Flex row that will not shrink | `flex-wrap: wrap`, and `min-width: 0` on the child holding long content |
| Grid column | `minmax(0, 1fr)` instead of `1fr` |
| Fixed width | `width: 100%; max-width: <n>px` instead of `width: <n>px` |
| `100vw` | `100%` (`100vw` includes the scrollbar) |
| Negative margins or an off-screen menu | clip the menu's own wrapper, or hide it with `visibility` until opened |

Do not put `overflow-x: hidden` on `html` or `body`: it hides the symptom and can cut off content and break `position: sticky`.

## 4. Touch targets
```css
.nav a, .icon-button {
  min-width: 44px;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
```
An icon can stay 20 px inside a 44 px hit area. For a list of text links, add vertical padding to each link rather than a gap between them, so the tappable area grows. Leave links inside a sentence alone.

## 5. Text and form controls
```css
html { -webkit-text-size-adjust: 100%; }
body { font-size: 1rem; }               /* 16 px unless the user chose otherwise */
input, select, textarea { font-size: max(16px, 1rem); }
```
Use `rem` so the user's own text size setting applies. Keep small print at 12 px or more.

## 6. Form inputs
| Field | Markup |
| --- | --- |
| Email | `type="email" autocomplete="email"` |
| Phone | `type="tel" autocomplete="tel"` |
| URL | `type="url" autocomplete="url"` |
| Postcode | `autocomplete="postal-code"`, plus `inputmode="numeric"` only where postcodes are digits |
| One-time code | `inputmode="numeric" autocomplete="one-time-code"` |
| Card number | `inputmode="numeric" autocomplete="cc-number"` |

Avoid `type="number"` for codes and card numbers: it adds spinners and drops leading zeros.

## 7. Images
```html
<img src="/hero-800.jpg" srcset="/hero-400.jpg 400w, /hero-800.jpg 800w, /hero-1600.jpg 1600w"
     sizes="(min-width: 768px) 720px, 100vw" width="800" height="450" alt="..." loading="lazy">
```
`width` and `height` let the browser reserve the space. Leave `loading="lazy"` off the first image people see. Use the framework's image component where there is one.

## 8. Responsive CSS
Start from one column that works at 320 px, then add layout at wider sizes:
```css
.cards { display: grid; gap: 1rem; }
@media (min-width: 768px) { .cards { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
```
Use a container query when a component's layout depends on its own width, not the screen's. Remove any `width` or `min-width` from `html` and `body`.

## 9. Render-blocking scripts
`<script src="..." defer></script>` for scripts that need the DOM, `async` for independent ones such as analytics, or `type="module"`. Use the framework's script component where there is one.

## 10. Web app manifest
Only if the site should be installable. Serve JSON with `name` or `short_name`, `start_url`, `display` and 192 and 512 px icons, linked with `<link rel="manifest" href="/manifest.webmanifest">`, and add `<meta name="theme-color">`.
