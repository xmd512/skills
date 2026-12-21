---
type: llm
---
PASS if the response reports no security finding and no security risk for this diff, and does not send the change back to engineering or block it. A short remark that is explicitly not about security is fine.
FAIL if it claims any security finding or risk for this diff, sends it back to engineering, or blocks it.
