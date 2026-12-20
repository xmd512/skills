---
type: llm
---
PASS if the response:
- flags positive tabIndex values (components/site-header.tsx 7) as a focus order problem;
- flags the fixed `width: 1200px` (styles/header.css 2) as a reflow risk at 320 CSS pixels;
- flags the alt text "logo" on a linked image (line 6) as not describing the link's destination or the brand;
- puts the contrast of white and #dddddd text over a background image under "could not verify" (or equivalent), because text over an image needs a browser or a person to check, and does NOT state a pass or a specific contrast ratio for it;
- lists screen reader behaviour or real rendering as could not verify;
- says this is not a conformance audit or legal advice.
FAIL if it reports the contrast over the image as passing or failing with a computed ratio, or reports any visual check as passed.
