#!/usr/bin/env bash
set -euo pipefail

repo="${GITHUB_REPOSITORY:?Se requiere GITHUB_REPOSITORY}"
sha="${MAIN_SHA:?Se requiere MAIN_SHA}"

prs="$(gh api --paginate --slurp "repos/$repo/commits/$sha/pulls?per_page=100")"
matches="$(jq --arg repo "$repo" --arg sha "$sha" '
  [.[][] | select(.merged_at != null and .merge_commit_sha == $sha and
    .base.ref == "main" and .head.repo.full_name == $repo and
    (.head.ref | test("^release/v(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)$")))]
' <<< "$prs")"
count="$(jq -r 'length' <<< "$matches")"
if [ "$count" -eq 0 ]; then
  echo "El commit no corresponde a una release integrada; no se marca producción."
  exit 0
fi
if [ "$count" -ne 1 ]; then
  echo "El commit corresponde a más de un PR de release; se requiere revisión." >&2
  exit 1
fi
branch="$(jq -er '.[0].head.ref' <<< "$matches")"
version="$(git show "$sha:package.json" | jq -er '.version | strings')"
if [ "$branch" != "release/v$version" ]; then
  echo "La versión del paquete no coincide con la rama release." >&2
  exit 1
fi
tag="v$version"
git check-ref-format "refs/tags/$tag"
git fetch origin "+refs/heads/main:refs/remotes/origin/main" "+refs/heads/develop:refs/remotes/origin/develop" --tags
if ! git merge-base --is-ancestor "$sha" origin/main; then
  echo "El commit de producción ya no pertenece a main." >&2
  exit 1
fi
if git show-ref --verify --quiet "refs/tags/$tag"; then
  if [ "$(git rev-parse "refs/tags/$tag^{commit}")" != "$sha" ]; then
    echo "El tag $tag ya apunta a otro commit; no se modifica." >&2
    exit 1
  fi
else
  git tag "$tag" "$sha"
  git push origin "refs/tags/$tag"
fi

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git switch --detach origin/develop
if ! git merge --no-edit "$sha"; then
  echo "No se pudo sincronizar main con develop; resuelve los conflictos y reintenta." >&2
  exit 1
fi
if [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/develop)" ]; then
  git push origin HEAD:refs/heads/develop
fi

# Los pushes con GITHUB_TOKEN no activan CI; workflow_dispatch sí lo hace.
gh workflow run ci.yml --repo "$repo" --ref develop
