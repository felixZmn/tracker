# Tracker

OIDC-only web app for personal and household expense/income tracking with exact integer money math and Sankey cashflow.

## Prerequisites

- Node.js 26+
- pnpm
- Docker (PostgreSQL)

## Local database (Docker)

Start Postgres for local development (port **5433** → container `5432`):

```bash
docker compose up -d
```

Useful variants:

```bash
docker compose up -d --wait   # wait until Postgres is healthy
docker compose ps             # status
docker compose logs -f postgres
docker compose down           # stop (keeps volume)
docker compose down -v        # stop and wipe data volume
```

Default connection (also in `.env.example`):

`postgresql://tracker:tracker@localhost:5433/tracker?schema=public`

## Setup

```bash
export PATH="$HOME/.local/node/bin:$PATH"   # if needed
docker compose up -d
cp .env.example .env                       # set DATABASE_URL, AUTH_SECRET, AUTH_OIDC_*
pnpm install
pnpm prisma migrate deploy
pnpm dev
```

## Scripts

| Command | Purpose |
|---------|---------|
| `pnpm dev` | Next.js dev server |
| `pnpm build` | Production build |
| `pnpm test:unit` | Domain unit tests |
| `pnpm test` | Unit + integration + contract (needs DB) |
| `pnpm test:e2e` | Playwright (set `E2E_OIDC_READY=1` for full OIDC) |
| `pnpm recurring:run` | Trigger recurring generation locally (needs `SCHEDULER_SECRET` + running dev server) |

## Recurring scheduler (Kubernetes)

The Helm chart enables daily recurring generation by default and auto-provisions
a release-scoped scheduler Secret when one is not supplied. See
[`charts/tracker/README.md`](charts/tracker/README.md#recurring-scheduler) for
production configuration and upgrade details.

Local manual run (dev server on port 3000):

```bash
export SCHEDULER_SECRET=your-dev-secret   # must match .env
pnpm recurring:run
```

See `specs/015-recurring-background-scheduler/quickstart.md` for validation steps.

## Spec Kit

Feature artifacts live under `specs/` (current packaging plan: `specs/021-auto-release-on-main/`).

## Kubernetes / Helm (private ghcr.io)

Tracker can be installed from a private OCI Helm chart and image on **ghcr.io**.

```bash
# Login (packages are private)
echo "$GHCR_TOKEN" | helm registry login ghcr.io -u USER --password-stdin

helm upgrade --install tracker oci://ghcr.io/<owner>/charts/tracker \
  --version <version> \
  --namespace tracker --create-namespace \
  -f my-values.yaml

# Default install is ClusterIP-only — port-forward to reach the app:
kubectl -n tracker port-forward svc/tracker 3000:3000
```

| Topic | Where |
|-------|--------|
| Chart values & exposure (Ingress / Gateway API) | `charts/tracker/README.md` |
| External, bundled, and Crunchy PostgreSQL | `charts/tracker/README.md` |
| Validation matrix | `specs/006-helm-k8s-deploy/quickstart.md` |
| OCI / Renovate contracts | `specs/006-helm-k8s-deploy/contracts/` |

Enable **at most one** of Ingress or Gateway API via values; both off is valid (ClusterIP). Bundled Postgres is on by default with a durable PVC and can be disabled for an external `DATABASE_URL` secret.

Dependency updates: Renovate runs weekly from `.github/workflows/renovate.yml`, with minor/patch automerge. Releases: every merge to `main` that changes shipping paths (app, chart, Dockerfile, lockfile, …) publishes a new private image and matching Helm chart to ghcr.io. CI derives the next semver from conventional commits (`feat` → minor, `type!:` / `BREAKING CHANGE` → major, everything else including Renovate → patch), stamps the chart at package time, then creates tag `vX.Y.Z` and a GitHub Release. Docs-only / `[skip release]` commits do not publish.
