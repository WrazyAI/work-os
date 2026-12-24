#!/usr/bin/env bash
# CodeQL saves a new scan database for every commit on main. Left alone they
# fill the repository's Actions cache, and GitHub then evicts the companion's
# Rust caches, which doubles the length of a release build. Only the newest
# database of each language is reused, so the older ones can go.

set -euo pipefail

repository="${GH_REPO:-${GITHUB_REPOSITORY:-}}"
dry_run="${CODEQL_CACHE_DRY_RUN:-true}"
prefix="codeql-overlay-base-database-"

if [[ -z "$repository" ]]; then
  echo "GH_REPO or GITHUB_REPOSITORY is required" >&2
  exit 1
fi

case "$dry_run" in
  true|false) ;;
  *)
    echo "CODEQL_CACHE_DRY_RUN must be true or false" >&2
    exit 1
    ;;
esac

# Keys end in -<commit>-<run>-<attempt>. A key of any other shape is left alone.
stale="$(gh api --paginate --slurp "/repos/$repository/actions/caches?per_page=100&key=$prefix" | jq -r --arg prefix "$prefix" '
  [.[].actions_caches[]
    | select((.key | startswith($prefix)) and (.key | test("-[0-9a-f]{40}-[0-9]+-[0-9]+$")))
    | . + {family: (.ref + " " + (.key | sub("-[0-9a-f]{40}-[0-9]+-[0-9]+$"; "")))}]
  | group_by(.family)[]
  | sort_by(.created_at) | reverse | .[1:][]
  | [(.id | tostring), .created_at, (.size_in_bytes | tostring), .key] | @tsv
')"

count=0
failed=0
while IFS=$'\t' read -r id created_at size key; do
  [[ -n "$id" ]] || continue
  count=$((count + 1))
  if [[ "$dry_run" == "true" ]]; then
    echo "Would delete $id ($created_at, $size bytes, $key)"
  else
    echo "Deleting $id ($created_at, $size bytes, $key)"
    if ! answer="$(gh api --silent --method DELETE "/repos/$repository/actions/caches/$id" 2>&1)"; then
      # GitHub may have evicted it since the list was read; anything else is a failure.
      if [[ "$answer" != *"HTTP 404"* ]]; then
        echo "::error::Could not delete cache $id: $answer"
        failed=$((failed + 1))
      fi
    fi
  fi
done <<< "$stale"

echo "Older scan databases: $count, not deleted: $failed (dry run: $dry_run)."
[[ "$failed" == "0" ]]
