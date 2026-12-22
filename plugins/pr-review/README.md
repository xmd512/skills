# pr-review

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

## Example chat output

An illustrative run, written by hand to show the format. The repository, pull requests and results are made up; this is not output from a real run. In a terminal the fenced parts are monospace and the rest is ordinary text. Ask for "plain" or "quiet" output to drop the header, the progress lines and the emoji.

> /pr-review https://github.com/example/shop/pulls

```text
── pr-review ───────────────────────────────────────────────────
  target  example/shop · 3 open pull requests
    mode  merges what passes the gate
    note  merging can deploy; the gate decides every merge
```

```text
Ord  PR     Title                         Closes   Status
────────────────────────────────────────────────────────────────────────
1    #12    Add CI workflow               #10      ready
2    #14    Guest checkout                #11      stacked on #12
3    #15    Fix price rounding            -        ready

Expected conflicts: none. Merging to main deploys the shop.
```

`✓ 1/4  #12 reviewed, round 1 of 2 (2 findings)`

`✓ 2/4  #12 fixed (2 findings in a1b2c3d, 2 tests added)`

```text
================================================================
GATE  #12  MAY MERGE  (reviewed a1b2c3d)
================================================================
```

`✓ 3/4  #12 passed the gate`

`✓ 4/4  #12 merged at a1b2c3d, branch deleted (1 of 3 in the plan)`

`? 1/4  #14 reviewed, round 1 of 2 (1 finding, 1 could not verify without you)`

```text
================================================================
QUESTION FOR YOU  #14
Should a guest's cart survive sign-in, or start empty?
After you answer: I fix it either way, with a test, and re-run the gate.
================================================================
```

`✓ 1/4  #15 reviewed, round 1 of 2 (0 findings)`

```text
================================================================
GATE  #15  MAY NOT MERGE
reason: checks failed on e4f5a6b
================================================================
```

`x 3/4  #15 stopped at the gate (1 blocker)`

```text
PR    Title                 Result     Detail
────────────────────────────────────────────────────────────────────────
#12   Add CI workflow       merged     a1b2c3d, branch deleted
#14   Guest checkout        needs you  question below
      Should a guest's cart survive sign-in, or start empty?
#15   Fix price rounding    failed     checks failed on e4f5a6b
────────────────────────────────────────────────────────────────────────
merged 1 · needs you 1 · failed 1
Not verified: the deploy after #12 (no deploy status was readable).
```

```text
── pr-review ───────────────────────────────── 2026-12-20 ──
pr-review on shop: 1 merged, 1 needs you, 1 failed
     PRs  3 planned: 1 merged, 1 needs you, 1 failed
   marks  x 1 blocker  ? 1 could not verify  * 1 clear
     run  * ? x
    time  6m 40s
── pr-review ────────────────────────────── safe to share ──
```

Also:
- Fix the failing checks on #15.

Next: answer the question on #14, then run `/pr-review` again
