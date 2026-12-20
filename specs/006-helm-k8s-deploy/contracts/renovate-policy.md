# Contract: Renovate policy

## Schedule

- Run **once per week** via the GitHub Actions cron in `.github/workflows/renovate.yml` (Monday 03:00 UTC). `renovate.json` uses `"at any time"` so delayed workflow runs still create update PRs. Hourly PR creation is unlimited so one weekly run can open the grouped update plus pending majors. The workflow sets `RENOVATE_DOCKER_MAX_PAGES=10` so Docker Hub tag timestamps stay available for the 3-day `minimumReleaseAge` check.

## Managers / scope (MUST cover)

| Area | Examples |
|------|----------|
| Application libraries | npm / pnpm lockfile |
| Container base images | Dockerfile `FROM` digests/tags; `docker-compose.yml` service images |
| CI workflow deps | GitHub Actions versions |
| Helm / chart deps | `charts/tracker/Chart.yaml` dependencies (e.g. bitnami/postgresql) |

## Automerge

| Update type | Behavior |
|-------------|----------|
| Minor | Packed into **one** weekly PR with other non-major updates; automerge when required status checks pass |
| Patch / bugfix | Packed into that same weekly PR (including non-major security/OSV upgrades); automerge when required status checks pass |
| Major | Separate PR per major (including major security upgrades) — **no** automerge |

## Held majors

These stay closed until the matching runtime or ecosystem constraint is gone:

| Dependency | Hold | Why |
|------------|------|-----|
| `typescript` | `<7` | Current `typescript-eslint` / `eslint-config-next` reject TS 7 |
| Renovate workflow Node | `24` | Renovate 44 refuses to start on Node 26 |
| Docker `postgres` | `<19` | CI/chart stay on Postgres 18; do not jump CI/local to 19 alone |

## Post-merge

Eligible merges to the default branch that affect app/chart/build MUST trigger the release workflow that publishes private image + chart to ghcr.io (see [oci-artifacts.md](./oci-artifacts.md) and [`specs/021-auto-release-on-main/`](../../021-auto-release-on-main/)).

Renovate commit subjects are free-form; CI treats them as **patch** when shipping paths change (`package.json`, lockfile, `Dockerfile`, `charts/**`, app sources). Pure `.github/**` bumps do not publish. Renovate MUST NOT bump the placeholder `Chart.yaml` `version` / `appVersion` (it only manages `dependencies:`).

## Explicit non-goals

- Automerge of major upgrades
- Renovate inside the **consumer** cluster upgrading Helm releases from ghcr.io
