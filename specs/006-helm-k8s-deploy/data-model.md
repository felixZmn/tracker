# Data Model: Helm Deploy & Release Automation

This feature does not add Prisma/application ledger entities. The “model” is the deploy and release configuration surface.

## Entities

### HelmReleaseConfiguration

Logical configuration for one install of chart `tracker`.

| Field | Type | Notes |
|-------|------|--------|
| releaseName | string | Helm release name |
| namespace | string | Target namespace |
| image.registry | string | Default `ghcr.io` |
| image.repository | string | Default `<owner>/tracker` (image name/path; no registry host) |
| image.tag | string | Usually `appVersion` |
| image.pullPolicy | enum | IfNotPresent / Always |
| imagePullSecrets | string[] | Required for private ghcr pulls |
| service.type | enum | ClusterIP (default) |
| service.port | int | Container/service port (e.g. 3000) |
| ingress.enabled | bool | Default false |
| gateway.enabled | bool | Default false |
| postgresql.enabled | bool | Default true |
| database.urlSecret | object | Ref to Secret key with `DATABASE_URL` when external/bundled wiring |
| auth / app env | secret refs | `AUTH_SECRET`, `AUTH_URL`, OIDC vars, `APP_BASE_URL` — never plaintext defaults for real secrets |

**Relationships**: Exactly one Service; zero-or-one Ingress; zero-or-one HTTPRoute; zero-or-one bundled PostgreSQL sub-release; application Deployment depends on DB readiness when bundled.

### ExposureMode

Derived state from flags:

| ingress.enabled | gateway.enabled | Mode |
|-----------------|-----------------|------|
| false | false | ClusterIPOnly (valid default) |
| true | false | Ingress |
| false | true | GatewayAPI |
| true | true | **Invalid** — rejected by schema/template (at most one; neither is allowed) |

### DatabaseMode

| postgresql.enabled | Requirements |
|--------------------|--------------|
| true | Subchart/workload created; persistence enabled; app `DATABASE_URL` points at in-cluster service; credentials via subchart auth secrets |
| false | No bundled DB workload; operator MUST provide external `DATABASE_URL` (or host/user/password/db composition) via existing Secret |

**Validation**: External mode without connection secret → install fails (schema + notes).

### PersistentDatabaseVolume

When bundled DB enabled:

| Field | Rule |
|-------|------|
| persistence.enabled | true by default |
| size / storageClass | operator-overridable |
| lifecycle | Survives pod restart; uninstall retention per Helm/subchart uninstall policy (document data loss on `helm uninstall` if PVC deleted) |

### ApplicationImage

| Field | Rule |
|-------|------|
| registry path | `ghcr.io/<owner>/tracker` |
| visibility | private |
| tags | semver (`X.Y.Z`) and `sha-<short>` |
| producedBy | GitHub Actions `ci` workflow on manual tag `vX.Y.Z` |

### ChartPackage

| Field | Rule |
|-------|------|
| name | `tracker` |
| OCI ref | `oci://ghcr.io/<owner>/charts/tracker` |
| version | semver from committed Chart.yaml; published on manual tag `chart-X.Y.Z` |
| tag gate | `chart-X.Y.Z` must equal Chart.yaml `version` |
| visibility | private |

### DependencyUpdateProposal

| Field | Rule |
|-------|------|
| managers | npm, dockerfile/base images, github-actions, helm chart deps |
| schedule | weekly |
| automerge | minor + patch when checks pass |
| major | PR only, no automerge |

### ReleaseArtifacts

Produced separately via manual tags (never auto on default-branch merge alone):

1. Image: push tag `vX.Y.Z` → `ghcr.io/<owner>/tracker:X.Y.Z` (+ `sha-<short>`)
2. Chart: push tag `chart-X.Y.Z` → OCI chart when tag matches Chart.yaml

**Failure rule**: If any required push fails, the workflow fails (no silent partial “success”).

## State transitions

### Chart install / upgrade

```text
values validated → resources applied → (optional) PVC bound → DB ready → app migrate deploy → app ready → probes pass
```

Invalid values (dual exposure, missing external DB) → **fail before/at template render**.

### Renovate → release

```text
weekly scan → PR(s) → CI green → automerge (minor/patch) → merge to default branch
→ (optional) human tags vX.Y.Z and/or chart-X.Y.Z to publish
```

Major → PR remains open until human merge.

## Uniqueness / identity

- Helm release identity: `(namespace, releaseName)`
- Artifact identity: image digest + chart version
- No change to expense/transaction identity in the application data model
