# Contract: OCI artifacts (ghcr.io)

> **Live producer contract** for image+chart publish is
> [`specs/021-auto-release-on-main/`](../../021-auto-release-on-main/)
> (merge to `main` → image + chart + `vX.Y.Z` tag). Spec 017 (manual tag push)
> is superseded. Tables below describe install coordinates.

## Image

| Property | Value |
|----------|--------|
| Name | `ghcr.io/<github_repository_owner>/tracker` |
| Visibility | **private** |
| Tags per release | `<semver>` and `sha-<shortsha>` |
| Primary producer | GitHub Actions `ci` workflow on push to `main` (when shipping paths change) |
| Labels | `org.opencontainers.image.revision` = commit SHA; `org.opencontainers.image.version` = semver |
| Consumer auth | `imagePullSecrets` / registry credentials on the cluster |

## Helm chart (OCI)

| Property | Value |
|----------|--------|
| Ref | `oci://ghcr.io/<github_repository_owner>/charts/tracker` |
| Chart name | `tracker` |
| Visibility | **private** |
| Version | Semver computed by CI (`scripts/compute-next-version.sh`); stamped via `helm package --version/--app-version` |
| Default image | Packaged `values.yaml` sets `image.tag` to the same `X.Y.Z` |
| Install auth | `helm registry login ghcr.io` (or equivalent) before `helm install/upgrade` |

## Release triggers

| Artifact | Trigger | Notes |
|----------|---------|--------|
| App image + Helm chart | Push to `main` with shipping-path changes (or `workflow_dispatch`) | Same pipeline; chart publish waits for matching image |
| Git tag + GitHub Release | After successful image + chart publish | Tag `vX.Y.Z` is created last (no separate tag-triggered workflow) |

Identical artifacts on retry are skipped; differing content for an existing version **fails** (no overwrite).

If image push or chart push fails → workflow **fails** (no green run without artifacts).

## Out of scope

- Consumer-cluster Renovate / GitOps watching these OCI artifacts to auto-upgrade installed releases
