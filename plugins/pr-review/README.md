# review

`/pr-review` reviews pull requests, fixes what it finds, merges what passes and deletes the branches.

```text
/pr-review https://github.com/owner/repo/pull/12     one PR (and the unmerged PRs it is stacked on)
/pr-review https://github.com/owner/repo/pulls       every open PR
/pr-review                                           the current repo, after you confirm
/pr-review --dry-run                                 show the merge order only
/pr-review --no-merge                                review and fix only
```

It works out the merge order first: stacked branches, "Depends on #n" lines and shared files.

A PR is merged only when a fresh review finds nothing important, nothing is waiting on your decision and every review thread is resolved, no reviewer has requested changes, checks and tests pass on that exact commit, it merges cleanly, and you wrote it. Anything that needs your judgement stays open with the question.

Install: `/plugin marketplace add xmd512/skills`, then `/plugin install pr-review@xavier-engineering`.

**Merging can deploy.** Use `--no-merge` if you want to merge yourself. On GitHub you can't approve your own PR, so "approved" here means this gate, not a GitHub approval.
