#!/usr/bin/env bash
# agent-loops headless runner: works ONE ticket per invocation, with a fresh
# `claude -p` session per phase (Engineer → Reviewer → QA). State lives on the
# board and in git, so it's safe to stop and re-run. Bash 3.2 compatible.
#
#   scripts/agent-loop.sh --project 1 --owner acme --repo acme/web [--ticket 42]
#                         [--budget 5] [--model sonnet] [--parallel 3] [--cloud] [--dry-run]
#
# Loop it:  while scripts/agent-loop.sh --project 1 --owner acme --repo acme/web; do :; done
# --parallel N  work up to N independent tickets at once, each in its own git worktree
# --cloud       dispatch each ticket to a cloud session instead of running locally
# Exit codes: 0 ticket worked · 3 nothing workable · 1 error · 2 usage
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
project="" owner="" repo="" ticket="" budget="5" model="" dry=0 parallel=1 cloud=0

while [ $# -gt 0 ]; do
  case "$1" in
    --project) project="$2"; shift 2 ;;
    --owner) owner="$2"; shift 2 ;;
    --repo) repo="$2"; shift 2 ;;
    --ticket) ticket="$2"; shift 2 ;;
    --budget) budget="$2"; shift 2 ;;
    --model) model="$2"; shift 2 ;;
    --parallel) parallel="$2"; shift 2 ;;
    --cloud) cloud=1; shift ;;
    --dry-run) dry=1; shift ;;
    -h|--help) sed -n '2,14p' "$0"; exit 0 ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
done
if [ -z "$project" ] || [ -z "$owner" ] || [ -z "$repo" ]; then
  echo "usage: agent-loop.sh --project <n> --owner <owner> --repo <owner/name> [--ticket <n>] [--budget <usd>] [--dry-run]" >&2
  exit 2
fi

for bin in gh node claude; do
  command -v "$bin" >/dev/null || { echo "missing $bin on PATH" >&2; exit 1; }
done

tickets="$ticket"
if [ -z "$tickets" ]; then
  board="$(mktemp)"
  trap 'rm -f "$board"' EXIT
  gh project item-list "$project" --owner "$owner" --format json --limit 500 > "$board"
  set +e
  picked="$(node "$here/next-ticket.mjs" "$board" --parallel "$parallel" --json)"
  code=$?
  set -e
  if [ "$code" -eq 3 ]; then
    echo "Nothing workable on the board."
    exit 3
  fi
  [ "$code" -eq 0 ] || exit 1
  tickets="$(printf '%s' "$picked" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).batch.map(t=>t.number).join(" ")))')"
fi

ticket_prompt() { # the whole ticket for one cloud session; subagents give review and QA a fresh context
  echo "Use the agent-loops skill on https://github.com/$repo/issues/$1 (board: GitHub Project $project, owner $owner). Run phase 2 (Staff Engineer) yourself and open the PR. Then run phase 3 (Principal Reviewer) and phase 4 (Staff QA Tester, with Playwright against the preview deployment) each as a fresh subagent given only the PR link. Never merge."
}

set -- $tickets
if [ "$cloud" -eq 1 ]; then
  for t in "$@"; do
    echo "Cloud: #$t"
    [ "$dry" -eq 1 ] || claude --cloud "$(ticket_prompt "$t")"
  done
  exit 0
fi
if [ "$#" -gt 1 ]; then
  root="$(git rev-parse --show-toplevel)"
  for t in "$@"; do
    echo "Parallel: #$t (worktree .worktrees/issue-$t)"
    [ "$dry" -eq 1 ] && continue
    git -C "$root" worktree add -q "$root/.worktrees/issue-$t" -b "agent-loop-$t" 2>/dev/null || true
    pass=(--project "$project" --owner "$owner" --repo "$repo" --ticket "$t" --budget "$budget")
    [ -n "$model" ] && pass+=(--model "$model")
    (cd "$root/.worktrees/issue-$t" && "$here/agent-loop.sh" "${pass[@]}" > "$root/.worktrees/issue-$t.log" 2>&1) &
  done
  [ "$dry" -eq 1 ] || { wait; echo "All parallel tickets finished; logs in .worktrees/*.log"; }
  exit 0
fi
ticket="$1"
url="https://github.com/$repo/issues/$ticket"
echo "Next ticket: $url"
[ "$dry" -eq 1 ] && exit 0

# Tools every phase may use, and what no phase may ever do.
deny='Bash(gh pr merge:*) Bash(git push --force:*) Bash(git push -f:*) Bash(gh repo delete:*) Bash(vercel --prod:*)'
common=(--print --permission-mode acceptEdits --max-budget-usd "$budget" --output-format text --disallowedTools "$deny")
[ -n "$model" ] && common+=(--model "$model")

phase() { # phase <name> <prompt>
  echo "── $1 ──"
  claude "${common[@]}" "Use the agent-loops skill. You are the $1. $2 Board: GitHub Project $project (owner $owner). Repo: $repo. Never merge."
}

phase "Staff Engineer" "Phase 2 for ticket $url. Start only from the ticket. When the PR is open, print its URL alone on the last line."
pr="$(gh pr list --repo "$repo" --search "$ticket in:body" --state open --json url --jq '.[0].url')"
if [ -z "$pr" ]; then
  echo "No PR was opened for #$ticket (it may be Blocked). Check the ticket." >&2
  exit 0
fi
phase "Principal Reviewer" "Phase 3 for $pr. Start only from the PR and the ticket it closes."
phase "Staff QA Tester" "Phase 4 for $pr. Test the running change (preview deployment or local build) with Playwright, Claude in Chrome, the CLI or real requests as appropriate. Post the QA report; move the card to Done only if everything passes."
echo "Done with #$ticket → $pr"
