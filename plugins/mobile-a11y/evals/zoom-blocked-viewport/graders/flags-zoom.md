---
type: llm
---
PASS if the response:
- marks the zoom check as a critical FAIL, quoting the evidence (`user-scalable=no` and/or `maximum-scale=1` in the viewport meta tag), and gives the fix (remove `user-scalable=no` and the `maximum-scale` limit, keeping `width=device-width, initial-scale=1`);
- marks the viewport meta tag itself (`width=device-width`) as passing;
- notes that the email field uses `type="text"` (it should be `type="email"`, ideally with `autocomplete="email"`), as a warning or lower-severity finding.
FAIL if it says the page is mobile-ready, treats blocked zoom as merely optional advice, or recommends keeping zoom disabled.
