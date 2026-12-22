# Finding the limit

A project produces its outcome through a chain of stages, and the weakest stage sets the result. This is the idea of the constraint from Eliyahu Goldratt's *The Goal* (1984): improving any stage other than the constraint does not improve the whole.

Walk the stages in order. Stop at the first one the evidence shows is failing; that is where the next unit of effort returns the most. A stage with no evidence either way is **not seen**: say so and keep walking.

| # | Stage | It is the limit when | Typical cheapest move |
| --- | --- | --- | --- |
| 1 | **Broken** | The default branch is red, users hit errors, data or security is at risk | Fix or revert the cause |
| 2 | **Stuck** | Finished work is not shipped: approved pull requests unmerged, a release not cut, a fix waiting on one decision | Ship it (ask first) |
| 3 | **Reach** | The thing works but few people arrive | Fix how it is found: description, listing, a demonstration, one announcement |
| 4 | **Activation** | People arrive but do not get to first value | Fix the step where they drop |
| 5 | **Retention** | People start and do not come back, or quality complaints repeat | Fix the top repeated complaint |
| 6 | **Capability** | Users ask for something specific and leave without it | Build the most-requested thing, smallest version |
| 7 | **Speed of change** | Shipping is slow or risky enough to block the stages above: slow checks, no tests on a part that keeps breaking | Remove the one thing slowing every change |

Reading the table:

- **Broken and stuck come first** because they are cheap and their value is already paid for.
- **Stage 7 is last on purpose.** More tests, refactors and tooling are the comfortable choice and rarely the limit. Pick it only when you can point at the changes it blocked.
- **The stages fit any project, not only products.** For a library, reach is discovery and activation is the first successful install and call. For an internal tool, reach is the team knowing it exists and activation is their first successful run.
- **What the project is for decides what counts.** A learning project has no reach problem. If the goal is not stated, the stages above 3 are still safe to judge; below that, say the answer depends on the goal.

When two stages both fail, the earlier one wins unless its fix is much larger and the later one is nearly free. Say which you chose and why.
