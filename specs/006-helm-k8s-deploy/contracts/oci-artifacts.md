# Contract: OCI artifacts (ghcr.io)

> **Live producer contract** for image+chart publish is
> [`specs/017-automated-release-process/contracts/oci-artifacts.md`](../../017-automated-release-process/contracts/oci-artifacts.md)
> (single tag `vX.Y.Z`). Tables below describe the **006-era dual-tag** path and
> remain as historical install coordinates only.

## Image

| Property | Value |
|----------|--------|
| Name | `ghcr.io/<github_repository_owner>/tracker` |
| Visibility | **private** |
| Tags per release | `<semver>` and `sha-<shortsha>` |
| Primary producer | GitHub Actions `ci` workflow on manual git tag `vX.Y.Z` |
| Consumer auth | `imagePullSecrets` / registry credentials on the cluster |

## Helm chart (OCI)

| Property | Value |
|----------|--------|
| Ref | `oci://ghcr.io/<github_repository_owner>/charts/tracker` |
| Chart name | `tracker` |
| Visibility | **private** |
| Version | Semver from committed `charts/tracker/Chart.yaml`; published only on manual tag `chart-X.Y.Z` |
| Tag gate | `chart-X.Y.Z` must equal `Chart.yaml` `version` or the chart-release workflow fails |
| Install auth | `helm registry login ghcr.io` (or equivalent) before `helm install/upgrade` |

## Release triggers

| Artifact | Trigger | Notes |
|----------|---------|--------|
| App image | Manual `git tag vX.Y.Z` + push | Same CI pipeline builds and pushes; no chart publish |
| Helm chart | Manual `git tag chart-X.Y.Z` + push | Separate `chart-release.yml`; never on branch merges or `v*` tags |

Bump `Chart.yaml` `version` in a PR first, merge, then tag `chart-<that-version>` and push the tag.

If image push or chart push fails → workflow **fails** (no green run without artifacts).

## Out of scope

- Auto-publish on default-branch merge
- Consumer-cluster Renovate watching these OCI artifacts to auto-upgrade installed releases
