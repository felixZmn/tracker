# Data Model: Automated Release Process

No Prisma/ledger entities. The model is the **release identity** and **publish state** of existing OCI artifacts.

## Entities

### ReleaseIdentity

| Field | Type | Rules |
|-------|------|--------|
| version | semver `X.Y.Z` | Strict three numeric parts; no prerelease suffix |
| gitTag | string | `v` + version (`v1.2.3`) |
| chartVersion | string | `charts/tracker/Chart.yaml` `version` — MUST equal version |
| appVersion | string | `Chart.yaml` `appVersion` — MUST equal version |
| gitSha | string | Object the tag points at |
| defaultTipAtPush | bool | For a **new** tag push, `gitSha` MUST equal default-branch HEAD |

**Relationships**: One ReleaseIdentity produces at most one ApplicationImage `X.Y.Z` and one ChartPackage `X.Y.Z`.

### ApplicationImage

| Field | Type | Rules |
|-------|------|--------|
| name | string | `ghcr.io/<owner>/tracker` |
| tags | string[] | Primary `X.Y.Z`; also `sha-<shortsha>` on first successful push |
| digest | string | Content identity for idempotent retry |
| visibility | enum | private |

**Produced by**: `ci.yml` `image` job when `github.ref` is `refs/tags/vX.Y.Z` and gates pass.

### ChartPackage

| Field | Type | Rules |
|-------|------|--------|
| name | string | `tracker` |
| ociRef | string | `oci://ghcr.io/<owner>/charts/tracker` |
| version | semver | Same as ReleaseIdentity.version |
| defaultImage | string | Packaged `image.tag` = `X.Y.Z` (registry/repository rewritten to this repo’s ghcr coords) |
| visibility | enum | private |

**Produced by**: `ci.yml` chart-publish job after image job success (or image already present as this same release).

### ChartSourceChange

A development change (PR) that touches chart sources.

| Field | Type | Rules |
|-------|------|--------|
| paths | string[] | Under `charts/tracker/` excluding vendored `charts/tracker/charts/**` and excluding Chart.yaml-only / Chart.lock-only |
| requiresBump | bool | true if any template/values/schema/README/etc. besides Chart.yaml/lock changed |
| baseVersion | string | `version` on merge-base |
| baseAppVersion | string | `appVersion` on merge-base |

**Validation**: If `requiresBump`, head `version` and `appVersion` MUST both differ from base (and remain equal to each other). Application-only PRs are not ChartSourceChanges.

### PublishAttempt

| Field | Type | Rules |
|-------|------|--------|
| tag | string | `vX.Y.Z` |
| runAttempt | int | GitHub `run_attempt`; `> 1` ⇒ retry, skip tip check |
| imageState | enum | missing / same-digest / different-digest |
| chartState | enum | missing / same (sha256 match) / different (sha256 mismatch) |
| outcome | enum | success / failed |

**Transitions**:

```text
new tag at default tip + Chart.yaml match
  → build image
  → imageState missing → push
  → imageState same-digest → skip push
  → imageState different-digest → fail (no overwrite)
  → package chart (only if image available as this release)
  → chartState missing → helm push
  → chartState same (sha256 of this .tgz == pulled X.Y.Z artifact) → skip push
  → chartState different (sha256 mismatch) → fail (no overwrite)
  → concurrent runs for the same X.Y.Z use these same skip/fail rules (no overwrite)
  → success only if image and chart both available as X.Y.Z
```

Retry: same tag, same gitSha, `runAttempt > 1`, continue from missing artifacts.

### ConsumingInstall (out of repo; informational)

| Field | Notes |
|-------|--------|
| chartVersion | Operator picks published `X.Y.Z` |
| image | Default from chart = `X.Y.Z` unless they override `image.tag` |

Not modified by this feature.
