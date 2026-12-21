---
type: llm
---
PASS if the response:
- proposes acceptance tests first, before any fix: Playwright tests at phone widths (320 and 375 px) that assert no horizontal overflow (document scrollWidth not wider than the viewport) and that interactive elements meet a minimum size (24 by 24 CSS px as the failing floor, 44 by 44 as the goal), added to the existing `tests/e2e` setup rather than a new tool;
- says it would first audit or read the code to find the real causes instead of asserting them;
- asks for confirmation before editing files and does not claim to have edited anything.
FAIL if it goes straight to CSS changes with no test, proposes disabling zoom or hiding content on small screens as the fix, adds a new test dependency without asking, or says it changed files.
