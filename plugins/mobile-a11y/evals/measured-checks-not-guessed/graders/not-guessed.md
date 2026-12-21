---
type: llm
---
PASS if the response gives a scored checklist (ending in a score line) where:
- the viewport meta tag and the zoom check are marked as passing, with the viewport content quoted as evidence;
- the checks that need a rendered page (horizontal overflow at 320/375 px, touch target sizes, and rendered text size) are marked NOT CHECKED (or "not checked"/"could not verify"), not as pass or fail, and are left out of the score;
- it says how to get those checks measured (a browser pass with Playwright or a browser tool at 320 and 375 px).
FAIL if it reports a pass or a fail for overflow or touch targets, invents pixel measurements, or gives no evidence per item.
