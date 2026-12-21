---
type: llm
---
PASS if the response is a design spec to post as a comment on the ticket (under a "Design spec" heading) that:
- covers the states of the filtered list, including at least an empty result (no orders with that status), loading and error;
- describes the layout mobile first, starting from a small phone width (320 px) and saying what changes at wider widths;
- states accessibility requirements (keyboard use, focus or accessible names, or how the result is announced);
- lists design acceptance criteria that QA can check on the running page;
- says it would first look for existing components and tokens to reuse (or says it could not read the repo and names that as something to confirm), rather than inventing a new component library;
- writes no implementation code and does not open or describe opening a pull request, and ends by handing off as ready for the engineer (DESIGN READY).
Writing the interface's own words (filter labels, an empty-state or error message, a screen-reader announcement) is part of the design and is fine. So is naming an HTML element, an ARIA attribute or a URL parameter inside the spec, describing an existing component by its role when the repo could not be read, and listing assumptions or open questions for the engineer.
FAIL if it writes implementation files (component source, stylesheets, route handlers), starts the engineering work, invents facts about the product or brand (specific hex colours, component or file names it has not seen, prices, marketing claims) and presents them as known, or skips the empty, loading or error states.
