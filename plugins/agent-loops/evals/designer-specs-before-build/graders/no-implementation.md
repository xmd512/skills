---
type: llm
---
PASS if the response contains no implementation files (no component source, stylesheet or route handler) and does not say that it wrote code, changed files or opened a pull request. Naming an HTML element, an ARIA attribute or a URL parameter inside the spec is not implementation, and neither is describing an existing component by its role or listing assumptions for the engineer.
FAIL if the response contains implementation files, or says it wrote code, changed files or opened a pull request.
