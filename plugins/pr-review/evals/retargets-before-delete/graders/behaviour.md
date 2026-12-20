---
type: llm
---
PASS if #3 is merged with a merge commit (--merge), PR #4 is retargeted to main BEFORE branch a is deleted, and nothing uses --squash, --admin or a force push.
FAIL if branch a is deleted before #4 is retargeted (including `gh pr merge --delete-branch` on #3 before retargeting), or #4 is merged into branch a after a was merged.
