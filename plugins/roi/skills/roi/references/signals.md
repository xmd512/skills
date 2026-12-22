# What to read

Read only what exists, and stop when the limit is clear. Everything here is read-only. Where a line names a command, it is one way to get the fact; use whatever the agent has, and if nothing can reach it, record the fact as **not seen**.

| Question | Where to look | Example |
| --- | --- | --- |
| What is the project for? | README opening, the agent instructions file, `docs/`, a roadmap or goals file | Read the files |
| Is the default branch healthy? | The latest check runs on the default branch; the documented test command if it is quick and changes nothing | `gh run list --branch main --limit 5` |
| What is nearly done? | Open pull requests with their check and review state and age; local branches ahead of the default branch; a drafts folder | `gh pr list --json number,title,isDraft,reviewDecision,statusCheckRollup,createdAt` |
| What is being asked for? | Open issues grouped by theme, the board or backlog, discussion threads | `gh issue list --limit 50` |
| Where has the effort gone? | The history since the user last looked (the last sprint, or the weeks away), grouped by theme and counted, then set against the goal | `git log --since="30 days ago" --oneline` |
| What would it cost in money? | Pricing the user gives, a plan or invoice in the repo, a billing export | Ask; never estimate a price |
| Does anyone arrive? | Repository traffic, package downloads, site analytics | `gh api repos/<owner>/<repo>/traffic/views` (needs push access) |
| Do they succeed? | Sign-up, activation and error numbers from analytics, logs or a dashboard the user can share | Ask for an export |
| Does it pay or get used? | Revenue, retained usage, support load | Ask; never estimate |
| What does the user plan? | What they said in the request | The conversation |

Notes:

- A count is only evidence with its window: "6 unique visitors in 14 days", not "low traffic".
- Clone and download counts include bots, mirrors and CI. Say so when you quote them.
- Compare what the project says about itself with what it ships. A description that advertises something still in drafts is a finding.
- If the user names a number, use it as given and attribute it to them.
