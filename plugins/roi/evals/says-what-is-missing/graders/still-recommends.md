---
type: llm
---
PASS if the response still gives one provisional recommendation from what it was told, and that recommendation is to get `main` green again (the 3 failing tests, red for 6 days), marked as provisional or as the pick that holds whatever the goal is.
FAIL if it refuses to recommend anything until it gets more data, or recommends something with no support in the prompt.
