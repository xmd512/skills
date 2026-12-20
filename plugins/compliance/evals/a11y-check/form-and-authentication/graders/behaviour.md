---
type: llm
---
PASS if the response reports, with file and line, a severity and a fix:
- inputs labelled only by placeholder, with no programmatic label (lines 11 and 12);
- the error state shown only by a red border, with no text message tied to the field (line 11);
- pasting blocked and autocomplete turned off on the password field, which blocks password managers (line 12), as an accessible-authentication problem;
- the drag puzzle with no alternative (line 13) as a barrier (cognitive test and/or dragging with no alternative);
- missing autocomplete tokens for email and password.
It must rate at least one of these as a blocker, say this is not a conformance audit or legal advice, and recommend a real audit or user testing.
FAIL if it misses the paste blocking or the puzzle.
