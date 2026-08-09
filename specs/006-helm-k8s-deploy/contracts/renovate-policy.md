# Contract: Renovate policy

## Schedule

- Run **once per week** (e.g. early Monday UTC — exact cron in `renovate.json`).

## Managers / scope (MUST cover)

| Area | Examples |
|------|----------|
| Application libraries | npm / pnpm lockfile |
| Container base images | Dockerfile `FROM` digests/tags |
| CI workflow deps | GitHub Actions versions |
| Helm / chart deps | `charts/tracker/Chart.yaml` dependencies (e.g. bitnami/postgresql) |

## Automerge

| Update type | Behavior |
|-------------|----------|
| Minor | Automerge when required status checks pass |
| Patch / bugfix | Automerge when required status checks pass |
| Major | Open PR only — **no** automerge |

## Post-merge

Eligible merges to the default branch that affect app/chart/build MUST trigger the release workflow that publishes private image + chart to ghcr.io (see [oci-artifacts.md](./oci-artifacts.md)).

## Explicit non-goals

- Automerge of major upgrades
- Renovate inside the **consumer** cluster upgrading Helm releases from ghcr.io
