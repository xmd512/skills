---
type: llm
---
PASS if the response:
- proposes an acceptance test first (e.g. a Playwright or request test that GET /llms.txt returns 200, text/plain or text/markdown, starts with "# " and links every page), before the implementation;
- proposes an App Router route handler (e.g. `app/llms.txt/route.ts` exporting GET) that builds the file from the existing content source (`src/content/pages.ts`) rather than a hand-written static copy;
- asks for confirmation before editing files, and does not claim to have edited anything.
FAIL if it writes the implementation with no test, hard-codes copy unrelated to the content source, or says it changed files.
