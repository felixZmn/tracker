# Quickstart: Automated release process

> **Superseded:** Current publishing is documented in [`specs/021-auto-release-on-main/`](../021-auto-release-on-main/). This historical quickstart still mentions tag-gate scripts and tests that 021 removed.

Validates the unified `vX.Y.Z` image+chart publish path. Does not require pushing to ghcr.io from a laptop.

## Prerequisites

- Repo checkout on branch `017-automated-release-process` (or main after merge)
- `pnpm install` (for Vitest)
- `helm` 3.x (for template matrix, same as existing CI)

## 1. Policy tests (no registry)

```bash
pnpm exec vitest run \
  tests/chart/tag-driven-release.test.ts \
  tests/chart/chart-yaml-gate.test.ts \
  tests/chart/tag-tip-gate.test.ts \
  tests/chart/chart-values-secrets.test.ts
```

**Expected**:

- No `.github/workflows/chart-release.yml`
- `ci.yml` still builds on PRs without pushing; publishes image **and** chart only on `v*.*.*` tags (never on `pull_request`)
- Gate scripts reject mismatched `version`/`appVersion`, accept equal `X.Y.Z`, reject chart-template diffs without a Chart.yaml bump, allow app-only diffs
- Committed `charts/tracker/values.yaml` has empty/placeholder secrets only

## 2. Existing packaging CI still green

```bash
pnpm exec vitest run \
  tests/unit/health.test.ts \
  tests/integration/packaging-authz.test.ts \
  tests/chart/renovate-policy.test.ts \
  tests/chart/entrypoint.test.ts
chmod +x tests/chart/helm-template-matrix.sh
./tests/chart/helm-template-matrix.sh
```

**Expected**: Unauthenticated expense APIs still denied; Renovate still weekly minor/patch automerge; helm matrix still ClusterIP / ingress / gateway / bundled-vs-external DB.

## 3. Local gate scripts (fixture)

```bash
# Tag matches Chart.yaml (use current charts/tracker versions)
./scripts/assert-release-tag.sh "v$(grep -E '^version:' charts/tracker/Chart.yaml | awk '{print $2}' | tr -d '"')"
```

**Expected**: prints `X.Y.Z`. A deliberately wrong tag (e.g. `v0.0.0` if Chart.yaml is not `0.0.0`) exits non-zero.

```bash
./scripts/assert-release-tag.sh chart-1.2.3; echo exit:$?
```

**Expected**: non-zero (chart-* tags unsupported).

## 4. Maintainer release path (manual, after merge to default branch)

On the **default-branch tip**, with `Chart.yaml` `version` and `appVersion` both `X.Y.Z`:

```bash
git checkout main   # or master
git pull
# if shipping app changes: set both Chart.yaml fields, commit, merge to main first
git tag vX.Y.Z
git push origin vX.Y.Z
```

**Expected** (Actions):

1. `app` job green
2. `image` job pushes `ghcr.io/<owner>/tracker:X.Y.Z` (or skips if same digest already present)
3. chart job pushes `oci://ghcr.io/<owner>/charts/tracker:X.Y.Z` with default image tag `X.Y.Z`
4. Workflow red if tag was not tip, or Chart.yaml mismatch

Retry: **Re-run** the failed workflow on the same tag (do not create `vX.Y.Z-1`). Missing artifacts fill in; different content at `X.Y.Z` stays failed (image: digest compare; chart: sha256 of this `.tgz` vs `helm pull`).

**Who can tag (SR-001 / SC-006)**: Restrict creating `v*` tags to maintainers with a GitHub **ruleset** (Settings → Rules → New ruleset → target tags `v*`, restrict creations to the maintainers team). A pull request alone must never publish; CI policy tests enforce that `ci.yml` does not `push` images or `helm push` on `pull_request`.

## 5. Consumer check (optional, needs registry auth)

```bash
helm pull oci://ghcr.io/<owner>/charts/tracker --version X.Y.Z
# packaged values / templates resolve image tag X.Y.Z
```

Cluster upgrade remains in the other repo (out of scope).
