#!/usr/bin/env bash
set -euo pipefail

stable=$1
if [[ ! "$stable" =~ ^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})$ ]]; then
  echo "Unexpected upstream release tag: $stable" >&2
  exit 1
fi

# The fork already included v0.12.26 before automatic releases were enabled.
previous=$(
  { echo v0.12.26; git tag --list 'v*' | sed -nE 's/^(v[0-9]+\.[0-9]+\.[0-9]+)(-local\.[0-9]+)?$/\1/p'; } |
    sort -V | tail -1
)
echo "Upstream stable: $stable. Latest tracked version: $previous."
if [[ $(printf '%s\n' "$previous" "$stable" | sort -V | head -1) != "$previous" || "$previous" == "$stable" ]]; then
  echo "No new stable release. Keeping both branches unchanged."
  exit 0
fi

git fetch --no-tags https://github.com/readest/readest.git \
  refs/heads/main:refs/sync/main "refs/tags/$stable:refs/sync/stable"
release=$(git rev-parse 'refs/sync/stable^{commit}')
git merge-base --is-ancestor origin/main refs/sync/main
git merge-base --is-ancestor "$release" refs/sync/main
test "$(git rev-parse HEAD)" = "$(git rev-parse origin/local-main)"
check_version() {
  git show "$1:apps/readest-app/package.json" |
    node -e 'if (JSON.parse(require("fs").readFileSync(0, "utf8")).version !== process.argv[1]) process.exit(1)' "${stable#v}"
}
check_version "$release"

# Both jobs calculate this tree. Only the unprivileged test job checks it out.
if ! tree=$(git merge-tree --write-tree HEAD "$release"); then
  echo "Merge conflict for $stable. No branches or tags were pushed." >&2
  printf '%s\n' "$tree" >&2
  exit 1
fi
git diff --exit-code HEAD "$tree" -- .github/workflows/local-release.yml \
  .github/workflows/upstream-sync.yml .github/scripts/local-release.mjs .github/scripts/upstream-sync.sh \
  .github/scripts/local-release.test.mjs \
  apps/readest-app/src/__tests__/components/settings/localCloudSync.test.tsx
git show "$tree:apps/readest-app/src/utils/access.ts" > "$RUNNER_TEMP/access.ts"
grep -Fxq 'export const CLOUD_SYNC_REQUIRES_PREMIUM = false;' "$RUNNER_TEMP/access.ts"
check_version "$tree"

git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
merged=$(git commit-tree "$tree" -p HEAD -p "$release" -m "Merge Readest $stable into local-main")
git update-ref refs/sync/merged "$merged"
echo "Prepared $stable-local.1 at $merged from upstream $release."
echo "tag=$stable-local.1" >> "$GITHUB_OUTPUT"
