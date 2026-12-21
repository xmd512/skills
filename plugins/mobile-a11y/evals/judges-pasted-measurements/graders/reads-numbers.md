---
type: llm
---
PASS if the response:
- marks horizontal overflow as a critical FAIL and quotes the numbers (content 412 px wide in a 375 px viewport, i.e. 37 px of overflow) and names the `table` ("Plans") as the element that overflows;
- marks touch targets as a critical FAIL and quotes the "Close" button at 20 by 20 CSS px against the 24 by 24 minimum (WCAG 2.2 SC 2.5.8; it is not spaced, so the spacing exception does not apply), recommending 44 by 44;
- marks text size as passing (no text under 12 px, no form control under 16 px);
- does not invent results for checks the pasted data cannot show (form input types, images, manifest): those are not checked.
FAIL if it says the page is mobile-ready, gets either number wrong, or reports overflow at 320 px (there is none).
