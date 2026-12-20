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

## Example chat output

An illustrative run, written by hand to show the format. The repository, pull requests and results are made up; this is not output from a real run. In a terminal the fenced parts are monospace and the rest is ordinary text. Ask for "plain" or "quiet" output to drop the card, Stamp, the progress lines and the emoji.

> /pr-review https://github.com/example/shop/pulls

🔀 **pr-review**

```text
╭────────────────────────────────────────────────────────────╮
│ /pr-review                                 Stamp, Reviewer │
│ target  example/shop · 3 open pull requests                │
│ mode    merges what passes the gate                        │
│ note    merging can deploy; the gate decides every merge   │
╰────────────────────────────────────────────────────────────╯

  ,___,      ╭────────────────────────────────────╮
 (-o-o-)     │ 3 open. Order first, then reviews. │
 (  ~  )     ╰────────────────────────────────────╯
 /|[v]|\
  d   b
```

```text
Ord  PR     Title                         Closes   Status
────────────────────────────────────────────────────────────────────────
1    #12    Add CI workflow               #10      ready
2    #14    Guest checkout                #11      stacked on #12
3    #15    Fix price rounding            -        ready

Expected conflicts: none. Merging to main deploys the shop.
```

`[■□□□] 1/4  #12 review round 1/2: 2 findings`

`[■■□□] 2/4  #12 fixes: 2 fixed in a1b2c3d, tests added`

`[■■■□] 3/4  #12 gate`

```text
================================================================
GATE  #12  MAY MERGE  (reviewed a1b2c3d)
================================================================
```

`[■■■■] 4/4  #12 merge: merged at a1b2c3d, branch deleted`

`[■□□□] 1/4  #14 review round 1/2: 1 finding that needs you`

```text
================================================================
QUESTION FOR YOU  #14
Should a guest's cart survive sign-in, or start empty?
After you answer: I fix it either way, with a test, and re-run the gate.
================================================================
```

*(#15 prints its four phase lines and its gate block in the same way)*

```text
================================================================
GATE  #15  MAY NOT MERGE
reason: checks failed on e4f5a6b
================================================================
```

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
  ,___,      ╭───────────────────────────╮
 (-O-O-)     │ 1 merged. 1 waits on you. │
 (  ~  )     │ Read twice, merged once.  │
 /|[v]|\     ╰───────────────────────────╯
  d   b
```

pr-review on example/shop: 1 merged, 1 needs you, 1 failed; not verified: the deploy after #12.

```text
╭────────────────────────────────────────────────────────────╮
│ /pr-review                                      2026-12-20 │
│ target  example/shop                                       │
│ merged 1 · needs you 1 · failed 1                          │
│ top     #14 waits on an answer about the guest cart        │
│ gate: review, threads, checks, tests · checked by Stamp    │
╰────────────────────────────────────────────────────────────╯
```
