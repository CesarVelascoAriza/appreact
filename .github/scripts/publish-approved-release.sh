#!/usr/bin/env bash
set -euo pipefail

repo="${GITHUB_REPOSITORY:?Se requiere GITHUB_REPOSITORY}"
number="${1:?Se requiere el número del PR}"
marker="<!-- ventabase-automatic-release -->"
pr="$(gh api "repos/$repo/pulls/$number")"
if ! jq -e --arg repo "$repo" '
  .state == "open" and .base.ref == "main" and
  .head.repo.full_name == $repo and (.head.ref | startswith("release/"))
' <<< "$pr" > /dev/null; then
  echo "El PR no es una release interna abierta hacia main."
  exit 0
fi

sha="$(jq -er '.head.sha' <<< "$pr")"
branch="$(jq -er '.head.ref' <<< "$pr")"
merge_sha="$(jq -r '.merge_commit_sha // empty' <<< "$pr")"
if [ -z "$merge_sha" ]; then
  echo "GitHub todavía no ha calculado el commit de prueba del PR." >&2
  exit 1
fi

reviews="$(gh api --paginate --slurp "repos/$repo/pulls/$number/reviews?per_page=100")"
if ! jq -e --arg sha "$sha" '
  [.[][] | select(.state == "APPROVED" or .state == "CHANGES_REQUESTED" or .state == "DISMISSED")]
  | sort_by(.submitted_at) | group_by(.user.login) | map(last)
  | (any(.[]; .state == "APPROVED" and .commit_id == $sha) and
     all(.[]; .state != "CHANGES_REQUESTED"))
' <<< "$reviews" > /dev/null; then
  echo "El commit actual necesita una aprobación y no debe tener cambios solicitados."
  exit 0
fi

checks="$(gh api --paginate --slurp "repos/$repo/commits/$merge_sha/check-runs?per_page=100&filter=latest")"
if ! jq -e '
  any(.[] | .check_runs[]; .name == "Lint, pruebas y compilación" and
    .app.slug == "github-actions" and .status == "completed" and .conclusion == "success")
' <<< "$checks" > /dev/null; then
  echo "Las pruebas del commit de integración actual todavía no han pasado."
  exit 0
fi

version="$(gh api "repos/$repo/contents/package.json?ref=$sha" --jq '.content' | base64 --decode | jq -er '.version | strings')"
if ! [[ "$version" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || [ "$branch" != "release/v$version" ]; then
  echo "La versión del paquete no coincide con la rama release." >&2
  exit 1
fi
tag="v$version"
git check-ref-format "refs/tags/$tag"
current="$(gh api "repos/$repo/pulls/$number")"
if ! jq -e --arg sha "$sha" --arg merge "$merge_sha" \
  '.state == "open" and .head.sha == $sha and .merge_commit_sha == $merge' <<< "$current" > /dev/null; then
  echo "El PR cambió durante la comprobación; no se publica la release."
  exit 0
fi

refs="$(gh api "repos/$repo/git/matching-refs/tags/$tag")"
ref="$(jq --arg ref "refs/tags/$tag" '[.[] | select(.ref == $ref)] | first // empty' <<< "$refs")"
if [ -n "$ref" ]; then
  if ! jq -e --arg sha "$sha" '.object.type == "commit" and .object.sha == $sha' <<< "$ref" > /dev/null; then
    echo "El tag $tag ya existe en otro objeto; no se modifica." >&2
    exit 1
  fi
else
  gh api --method POST "repos/$repo/git/refs" -f "ref=refs/tags/$tag" -f "sha=$sha" > /dev/null
fi

releases="$(gh api --paginate --slurp "repos/$repo/releases?per_page=100")"
release="$(jq --arg tag "$tag" '[.[][] | select(.tag_name == $tag)] | first // empty' <<< "$releases")"
if [ -n "$release" ]; then
  if ! jq -e --arg marker "$marker" \
    '.draft == false and .author.login == "github-actions[bot]" and ((.body // "") | contains($marker))' \
    <<< "$release" > /dev/null; then
    echo "El release existente para $tag no está gestionado por este flujo; no se modifica." >&2
    exit 1
  fi
  release_id="$(jq -er '.id' <<< "$release")"
else
  gh release create "$tag" --repo "$repo" --verify-tag \
    --title "$tag" --notes "Publicación automática de VentaBase.

$marker"
  release_id="$(gh api "repos/$repo/releases/tags/$tag" --jq '.id')"
fi
bash .github/scripts/cleanup-releases.sh "$release_id"
