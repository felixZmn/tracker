# Contract: OCI artifacts (unified tag)

Supersedes the dual-tag table in `specs/006-helm-k8s-deploy/contracts/oci-artifacts.md` for **how** artifacts are produced. Install coordinates are unchanged.

## Image

| Property | Value |
|----------|--------|
| Name | `ghcr.io/<github_repository_owner>/tracker` |
| Visibility | **private** |
| Tags per successful first push | `<semver>` and `sha-<shortsha>` |
| Primary producer | GitHub Actions `ci` workflow on git tag `vX.Y.Z` |
| Consumer auth | `imagePullSecrets` / registry credentials on the cluster |

## Helm chart (OCI)

| Property | Value |
|----------|--------|
| Ref | `oci://ghcr.io/<github_repository_owner>/charts/tracker` |
| Chart name | `tracker` |
| Visibility | **private** |
| Version | Semver `X.Y.Z` = `Chart.yaml` `version` = `appVersion` = tag without `v` |
| Default image | Packaged `image.tag` `X.Y.Z` at `ghcr.io/<owner>/tracker` |
| Install auth | `helm registry login ghcr.io` (or equivalent) before `helm install/upgrade` |

## Release trigger

| Artifact | Trigger | Notes |
|----------|---------|--------|
| App image **and** Helm chart | Push tag `vX.Y.Z` at **current default-branch tip** | One pipeline; no `chart-*` tag; not on branch merge |

### Gates (must all pass)

1. Tag matches `v[0-9]+.[0-9]+.[0-9]+` exactly.
2. Tagged commit is default-branch HEAD (`main` or `master`). Skipped on workflow **retry** (`run_attempt > 1`).
3. `Chart.yaml` `version` and `appVersion` both equal `X.Y.Z`.
4. `app` CI job (lint/unit/packaging tests) succeeded for this workflow run.
5. Image is available as this release (just pushed or same digest already present). Then chart is packaged and pushed (or skipped if the **sha256 of this run’s `.tgz` equals the pulled existing `X.Y.Z` artifact**).

### Failures

| Situation | Result |
|-----------|--------|
| Tag / Chart.yaml mismatch | Fail; no new chart; do not treat as success |
| New tag not at default tip | Fail; no image or chart publish |
| Image build fails | Fail; no chart publish |
| Remote `X.Y.Z` image digest ≠ this build | Fail; do not overwrite |
| Remote chart `X.Y.Z` sha256 ≠ this `.tgz` | Fail; do not overwrite |
| Image or chart push error | Fail (no green run without both artifacts available) |

### Retry

Re-run the **same** tag workflow. Missing artifacts are published; identical artifacts are success; different artifacts at `X.Y.Z` fail.

**Identity for “identical chart”**: sha256 of the packaged `.tgz` vs the artifact returned by `helm pull … --version X.Y.Z` (after extracting if the pull wraps a layer). Image identity remains the remote digest vs this build’s digest.

**Concurrency**: Two overlapping runs for the same `X.Y.Z` MUST apply the same skip / fail / push rules. Neither run may overwrite a different digest or a different chart sha256.

## Out of scope

- Auto-publish on default-branch merge
- `chart-X.Y.Z` tags
- Consumer-cluster auto-upgrade
- Chart-only publish that reuses a previous image tag without a new image
