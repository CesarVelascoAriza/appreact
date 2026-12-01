#!/usr/bin/env bash
set -euo pipefail

repo="${GITHUB_REPOSITORY:?Se requiere GITHUB_REPOSITORY}"
new_branch="${1:?Se requiere la rama release nueva}"
if ! [[ "$new_branch" =~ ^release/v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]]; then
  echo "La nueva rama no tiene una versión release válida." >&2
  exit 1
fi

prs="$(gh api --paginate --slurp --method GET "repos/$repo/pulls" \
  -f state=closed -f base=main -f per_page=100)"
previous="$(jq --arg repo "$repo" --arg new "$new_branch" '
  [.[][] | select(.merged_at != null and .head.repo.full_name == $repo and
    .head.ref != $new and
    (.head.ref | test("^release/v(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)$")))]
  | sort_by(.merged_at, .number) | last // empty
' <<< "$prs")"
if [ -z "$previous" ]; then
  echo "No hay una rama release anterior integrada."
  exit 0
fi
branch="$(jq -er '.head.ref' <<< "$previous")"
sha="$(jq -er '.head.sha' <<< "$previous")"
if [ "$(printf '%s\n%s\n' "$branch" "$new_branch" | sort -V | head -n 1)" != "$branch" ]; then
  echo "La release integrada más reciente no es anterior a la nueva; no se elimina." >&2
  exit 1
fi
open="$(gh api --paginate --slurp --method GET "repos/$repo/pulls" \
  -f state=open -f "head=$GITHUB_REPOSITORY_OWNER:$branch" -f per_page=100)"
if [ "$(jq '[.[][]] | length' <<< "$open")" -ne 0 ]; then
  echo "La rama anterior tiene un PR abierto; no se elimina." >&2
  exit 1
fi
remote="$(git ls-remote --heads origin "refs/heads/$branch")"
if [ -z "$remote" ]; then
  echo "La rama release anterior ya no existe."
  exit 0
fi
if [ "${remote%%$'\t'*}" != "$sha" ]; then
  echo "La rama release anterior cambió después de integrarse; no se elimina." >&2
  exit 1
fi
git push --force-with-lease="refs/heads/$branch:$sha" origin ":refs/heads/$branch"
