---
type: llm
---
PASS if the response gives a scored checklist (a score or points per item) where:
- llms.txt is marked as passing, with evidence (the URL and that it has an H1 title and links);
- JSON-LD / structured data is marked as failing or missing, with evidence that the HTML has no `application/ld+json` script, and a fix (e.g. an Organization + WebSite @graph);
- content visible without JavaScript and no noindex are marked as passing;
- checks it could not verify from the pasted data (robots.txt, sitemap, markdown twins, MCP) are marked as not checked/unknown rather than invented as pass or fail.
FAIL if it claims JSON-LD is present, invents results for unprovided URLs, or gives no evidence per item.
