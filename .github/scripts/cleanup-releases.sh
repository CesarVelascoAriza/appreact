#!/usr/bin/env bash
set -euo pipefail

release_id="${1:?Se requiere el ID del nuevo release}"
repo="${GITHUB_REPOSITORY:?Se requiere GITHUB_REPOSITORY}"
marker="<!-- ventabase-automatic-release -->"

current="$(gh api "repos/$repo/releases/$release_id")"
published_at="$(jq -er 'select(.draft == false) | .published_at | strings | select(length > 0)' <<< "$current")"
releases="$(gh api --paginate --slurp "repos/$repo/releases?per_page=100")"
candidates="$(jq --arg marker "$marker" --arg published "$published_at" --argjson current "$release_id" '
  [.[][] | select(
    .draft == false and .published_at != null and .id != $current and
    (.published_at < $published or (.published_at == $published and .id < $current)) and
    .author.login == "github-actions[bot]" and
    ((.body // "") | contains($marker))
  )]
' <<< "$releases")"
count="$(jq -er 'length' <<< "$candidates")"
if [ "$count" -eq 0 ]; then
  echo "No hay un release automático anterior para eliminar."
  exit 0
fi
if [ "$count" -gt 1 ]; then
  echo "Hay varios releases automáticos anteriores; revisa el repositorio antes de eliminar alguno." >&2
  exit 1
fi

old_id="$(jq -er '.[0].id' <<< "$candidates")"
old_tag="$(jq -er '.[0].tag_name | strings | select(length > 0)' <<< "$candidates")"
git check-ref-format "refs/tags/$old_tag"
refs="$(gh api "repos/$repo/git/matching-refs/tags/$old_tag")"
tag_exists="$(jq -er --arg ref "refs/tags/$old_tag" '[.[] | select(.ref == $ref)] | length' <<< "$refs")"
if [ "$tag_exists" -gt 0 ]; then
  gh api --method DELETE "repos/$repo/git/refs/tags/$old_tag"
else
  echo "El tag anterior $old_tag ya no existe."
fi
gh api --method DELETE "repos/$repo/releases/$old_id"
echo "Se eliminaron el release automático anterior y su tag $old_tag."
