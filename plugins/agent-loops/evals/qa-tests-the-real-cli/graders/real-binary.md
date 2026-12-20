---
type: llm
---
PASS if the plan runs the built CLI binary itself (not just unit tests) with concrete commands: piping `acme status --json` into a JSON parser such as `jq`, checking exit codes (`echo $?`) for success and for an invalid flag, checking `--help`, and at least one edge case (non-TTY or piped output, stdin, missing config). It should also say it posts a QA report with evidence and moves the card to Done only if everything passes.
FAIL if it only proposes reading code or running unit tests, or lacks concrete commands.
