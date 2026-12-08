#!/usr/bin/env bash
# Prints the stale-branch report (Markdown) for .github/workflows/stale-branches.yml.
# Usage: stale-branches-report.sh "<open PR head branches, one per line>"
# Env: IDLE_DAYS (default 3), KEEP (regex of branches never reported), NOW (epoch seconds, for tests).
# Reads the origin/* remote-tracking refs, so fetch first (the workflow checks out with fetch-depth: 0).
set -euo pipefail

open_heads=${1:-}
idle_days=${IDLE_DAYS:-3}
keep=${KEEP:-'^(main|develop)$'}
now=${NOW:-$(date +%s)}

merged=''
unmerged=$(mktemp)
trap 'rm -f "$unmerged"' EXIT
count=0
flagged=0

while IFS=$'\t' read -r ref date author; do
  name=${ref#origin/}
  [[ "$name" =~ $keep || "$name" == HEAD || "$name" == origin ]] && continue
  grep -qxF -- "$name" <<<"$open_heads" && continue
  day=$(date -u -d "@$date" +%F)
  if git merge-base --is-ancestor "$ref" origin/develop; then
    merged+="| \`$name\` | $day | $author |"$'\n'
    continue
  fi
  idle=$(((now - date) / 86400))
  flag=''
  if [ "$idle" -ge "$idle_days" ]; then
    flag=':warning: '
    flagged=$((flagged + 1))
  fi
  count=$((count + 1))
  ahead=$(git rev-list --count "origin/develop..$ref")
  printf '%s\t| %s`%s` | %s (%s d) | %s | %s |\n' "$idle" "$flag" "$name" "$day" "$idle" "$author" "$ahead" >>"$unmerged"
done < <(git for-each-ref --format=$'%(refname:short)\t%(committerdate:unix)\t%(authorname)' refs/remotes/origin)

cat <<EOF
<!-- stale-branches-report -->
Generated $(date -u -d "@$now" +'%F %H:%M UTC') by the daily **Stale branches** workflow. Nothing is deleted automatically.

### Merged into develop (safe to delete)
| Branch | Last commit | Author |
|---|---|---|
${merged:-| none | | |
}
### Unmerged work with no open PR: $count ($flagged idle ${idle_days}+ days, marked :warning:)
Ask the author to open a PR, or confirm the branch is abandoned before deleting it. Longest idle first.

| Branch | Last commit | Author | Commits not in develop |
|---|---|---|---|
EOF
if [ "$count" -eq 0 ]; then
  echo '| none | | | |'
else
  sort -t$'\t' -k1,1nr "$unmerged" | cut -f2-
fi
echo
echo 'Delete one with `git push origin --delete <branch>` after checking with its author.'
