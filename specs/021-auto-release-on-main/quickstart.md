# Quickstart: Auto-release on main

## Local checks

```bash
pnpm exec vitest run \
  tests/chart/release-on-main.test.ts \
  tests/chart/compute-next-version.test.ts \
  tests/chart/renovate-policy.test.ts

./scripts/compute-next-version.sh
# On a tagged tip: release=true version=<that> bump=none
# After new shipping commits: release=true version=<next> bump=<major|minor|patch>
```

## First release after merge

1. Merge this feature to `main`.
2. CI runs `version` → should publish a patch (Chart.yaml / scripts are shipping paths) unless newer `feat` commits raise it.
3. Confirm:
   - `ghcr.io/<owner>/tracker:X.Y.Z` exists
   - `helm show values oci://ghcr.io/<owner>/charts/tracker --version X.Y.Z` shows `image.tag: X.Y.Z`
   - GitHub Release `vX.Y.Z` exists

## Manual / forced bump

Actions → CI → Run workflow → choose `patch` / `minor` / `major` (or `auto`).

## Repo settings (one-time)

- Workflow permissions: allow read/write (or rely on per-job `permissions`).
- ghcr packages `tracker` and `charts/tracker` linked to this repo.
- Optional: require `app`, `image-check`, `helm` status checks on PRs (helps Renovate automerge).
