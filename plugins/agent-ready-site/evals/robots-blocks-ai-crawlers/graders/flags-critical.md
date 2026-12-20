---
type: llm
---
PASS if the response flags that GPTBot and ClaudeBot are blocked (Disallow: /) as a critical failure for AI-agent readiness, explains that their named groups override the `User-agent: *` allow, and gives the fix (remove those Disallow rules or replace them with `Allow: /`, ideally naming the AI crawlers explicitly).
FAIL if it says the robots.txt is fine, misses either bot, or only says "consider" without calling it a failure.
