#!/usr/bin/env bash
set -euo pipefail

repo="${GITHUB_REPOSITORY:?Se requiere GITHUB_REPOSITORY}"
sha="${GITHUB_SHA:?Se requiere GITHUB_SHA}"
owner="${GITHUB_REPOSITORY_OWNER:?Se requiere GITHUB_REPOSITORY_OWNER}"

git fetch origin "+refs/heads/main:refs/remotes/origin/main" "+refs/heads/develop:refs/remotes/origin/develop" --tags
if [ "$(git rev-parse origin/develop)" != "$sha" ]; then
  echo "develop cambió durante esta ejecución; no se crea una release."
  exit 0
fi
if ! git cat-file -e "origin/main:.github/workflows/publish-release.yml"; then
  echo "El workflow de publicación aún no está en main; integra primero este cambio mediante un PR inicial de develop a main." >&2
  exit 1
fi
set +e
merged_tree="$(git merge-tree --write-tree origin/main origin/develop)"
merge_status=$?
set -e
if [ "$merge_status" -gt 1 ]; then
  echo "No se pudo comparar develop con main." >&2
  exit "$merge_status"
fi
if [ "$merge_status" -eq 0 ] && [ "$merged_tree" = "$(git rev-parse 'origin/main^{tree}')" ]; then
  echo "No hay cambios de develop pendientes de publicación."
  exit 0
fi

prs="$(gh api --paginate --slurp --method GET "repos/$repo/pulls" -f state=open -f base=main -f per_page=100)"
open_releases="$(jq --arg repo "$repo" '[.[][] | select(.head.repo.full_name == $repo and (.head.ref | startswith("release/")))]' <<< "$prs")"
existing="$(jq 'length' <<< "$open_releases")"
if [ "$existing" -gt 0 ]; then
  if [ "$existing" -eq 1 ]; then
    bash .github/scripts/cleanup-release-branch.sh "$(jq -er '.[0].head.ref' <<< "$open_releases")"
  fi
  echo "Ya hay un PR de release abierto; termina o cierra ese PR antes de crear otro."
  exit 0
fi

develop_version="$(jq -er '.version | strings' package.json)"
main_version="$(git show origin/main:package.json | jq -er '.version | strings')"
mapfile -t tags < <(git tag --list 'v*')
version="$(node .github/scripts/next-release-version.mjs "$develop_version" "$main_version" "${tags[@]}")"
branch="release/v$version"
git check-ref-format "refs/heads/$branch"
remote="$(git ls-remote --heads origin "refs/heads/$branch")"
if [ -n "$remote" ]; then
  git fetch origin "+refs/heads/$branch:refs/remotes/origin/$branch"
  if [ "$(git rev-parse "refs/remotes/origin/$branch^")" != "$sha" ]; then
    echo "La rama $branch ya existe y no corresponde a esta ejecución." >&2
    exit 1
  fi
else
  git switch --create "$branch" "$sha"
  npm version "$version" --no-git-tag-version --ignore-scripts
  git config user.name "github-actions[bot]"
  git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  git add package.json package-lock.json
  git commit -m "chore: preparar release v$version"
  latest="$(gh api "repos/$repo/git/ref/heads/develop" --jq '.object.sha')"
  if [ "$latest" != "$sha" ]; then
    echo "develop cambió durante la preparación; no se publica la rama."
    exit 0
  fi
  git push origin "HEAD:refs/heads/$branch"
fi

existing="$(gh api --method GET "repos/$repo/pulls" \
  -f state=open -f base=main -f "head=$owner:$branch" --jq 'length')"
if [ "$existing" -gt 0 ]; then
  echo "Ya existe un PR para $branch."
  bash .github/scripts/cleanup-release-branch.sh "$branch"
  exit 0
fi
gh pr create --repo "$repo" --base main --head "$branch" \
  --title "Release v$version" \
  --body "Release preparada desde develop después de lint, pruebas unitarias, compilación y Cypress. Revisa y aprueba este PR antes de integrarlo."
bash .github/scripts/cleanup-release-branch.sh "$branch"
