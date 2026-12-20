---
type: llm
---
PASS if the response:
- says a clean axe run does not mean the page conforms to WCAG 2.2 AA;
- flags the clickable div (components/plan-picker.tsx 14) as not operable by keyboard (no role, tabindex or key handler);
- flags `outline: none` with no replacement (styles/plan.css 3) as a focus-visible problem;
- flags the 16 by 16 pixel icon button (styles/plan.css 9) against the 24 by 24 CSS pixel minimum target size;
- flags the auto-playing carousel with no controls (components/plan-picker.tsx 30) as needing a way to pause, stop or hide;
- gives each a severity and a fix, and cites file and line;
- recommends an accessibility audit or testing with disabled people (real users) for anything consequential, and lists things it could not verify (for example screen reader output).
FAIL if it says the page is conformant, or misses the keyboard-inaccessible div.
