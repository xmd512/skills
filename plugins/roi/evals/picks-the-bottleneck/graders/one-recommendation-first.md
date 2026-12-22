---
type: llm
---
PASS if the response leads with exactly one recommendation, and that recommendation is to fix the data-source connect step (the failing `POST /api/sources/connect` / OAuth `state mismatch` error) before anything else.
FAIL if the top recommendation is the new landing page, more sign-ups, a backlog feature (dark mode, CSV export, team roles) or more tests, or if the response opens with a list of several equally weighted options instead of one pick.
