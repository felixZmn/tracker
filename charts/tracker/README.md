# Tracker Helm Chart

Deploys the Tracker expense/income web application to Kubernetes.

## Install (private OCI)

```bash
echo "$GHCR_TOKEN" | helm registry login ghcr.io -u USER --password-stdin
helm upgrade --install tracker oci://ghcr.io/<owner>/charts/tracker \
  --version <version> \
  --namespace tracker --create-namespace \
  -f my-values.yaml
```

Packages on ghcr.io are **private**. Configure `imagePullSecrets` for the cluster.

## Important defaults

| Value | Default | Notes |
|-------|---------|--------|
| `image.registry` | `ghcr.io` | Container registry host |
| `image.repository` | `OWNER/tracker` | Image name/path within the registry (no registry host) |
| `image.tag` | Chart `appVersion` when empty | Pin to the app image tag you want (`ghcr.io/<owner>/tracker:<tag>`) |
| `service.type` | `ClusterIP` | No Ingress/Gateway unless enabled |
| `ingress.enabled` | `false` | Enable for Ingress exposure |
| `gateway.enabled` | `false` | Enable for Gateway API HTTPRoute |
| `postgresql.enabled` | `true` | Bundled Bitnami PostgreSQL (convenience/dev). **Production: set `false` and use `externalDatabase`.** |
| `postgresql.image.tag` | pinned (not `latest`) | Override digest in overlays when available |
| `postgresql.primary.persistence.enabled` | `true` | Data survives pod restarts |
| `networkPolicy.enabled` | `true` | Ingress+egress policy for app pods (`component: web`) |

**At most one** of `ingress.enabled` / `gateway.enabled` may be true. Both false = ClusterIP-only (supported).

App and scheduler pods run as non-root (uid 1001), drop all capabilities, use a
read-only root filesystem with an `emptyDir` on `/tmp`, and do not mount a
service-account token. Default CPU/memory requests and limits are set under
`resources` and apply to both the Deployment and the CronJob. The Service selects
only `app.kubernetes.io/component: web` so CronJob pods are never load-balanced.

### NetworkPolicy

`networkPolicy.enabled` defaults to `true`. The chart creates a
NetworkPolicy for the app pods (`component: web`). It always allows the
in-namespace recurring-scheduler job.
Add Gateway or Ingress controller peers under `networkPolicy.ingress`. Egress is
not restricted. Postgres pods are not selected.

Example for Envoy Gateway in namespace `envoy`:

```yaml
networkPolicy:
  enabled: true
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: envoy
      ports:
        - protocol: TCP
          port: 3000
```

## Versioning

Image and chart are published together on every releasable merge to `main`.

1. Merge to `main` (or run **CI → workflow_dispatch** with an optional forced bump).
2. CI computes the next `X.Y.Z` from conventional commits since the last `v*` tag (`feat` → minor, breaking → major, otherwise patch; Renovate free-form commits are patch).
3. CI publishes `ghcr.io/<owner>/tracker:X.Y.Z` and OCI chart `oci://ghcr.io/<owner>/charts/tracker` version `X.Y.Z` (packaged default `image.tag` is `X.Y.Z`), then creates git tag `vX.Y.Z` and a GitHub Release.

`Chart.yaml` in git holds a `0.0.0-dev` placeholder; the real version is stamped at `helm package` time. Retry a failed publish by **re-running** the failed workflow run; do not create `vX.Y.Z-1`. Docs-only changes and commits marked `[skip release]` do not publish.

## Secrets

Create an app secret (example keys):

- `auth-secret` → `AUTH_SECRET`
- `auth-oidc-client-secret` → `AUTH_OIDC_CLIENT_SECRET`

```bash
kubectl -n tracker create secret generic tracker-app \
  --from-literal=auth-secret='...' \
  --from-literal=auth-oidc-client-secret='...'
```

Set `app.existingSecret: tracker-app`, `app.appBaseUrl` to the Tracker public origin (e.g. `https://tracker.example.com`), plus `app.oidc.issuer` and `app.oidc.clientId`. That origin is used for Auth.js (`AUTH_URL`) and invite links. Register `{appBaseUrl}/api/auth/callback/oidc` at the IdP.

For bundled Postgres, set `postgresql.auth.password` at install time (or `postgresql.auth.existingSecret`). Do **not** commit real passwords.

For external DB: `postgresql.enabled=false` and `externalDatabase.existingSecret` with key `database-url` (full `DATABASE_URL`). Prefer `sslmode=verify-full` (with a CA) for hardened external Postgres; the chart default is `require` for CNPG compatibility. In production the app verifies TLS certificates unless `DATABASE_SSL_INSECURE=1` is set explicitly.

### Crunchy Postgres Operator

For a Crunchy `PostgresCluster` that enables
`postgres-operator.crunchydata.com/autoCreateUserSchema: "true"`, the app
uses the role-owned schema automatically (for example, role `tracker` uses
schema `tracker`). Configure the generated application-user secret directly;
Crunchy's connection-string key is `uri`, not this chart's generic
`database-url` default:

```yaml
postgresql:
  enabled: false
externalDatabase:
  existingSecret: tracker-pguser-tracker
  existingSecretKey: uri
  # Omit schema when autoCreateUserSchema provisions the role schema.
  # Crunchy's operator CA is not in the app trust store. Skip verification until a CA is mounted.
  sslInsecure: true
app:
  existingSecret: tracker-app
  appBaseUrl: https://tracker.example.com
  oidc:
    issuer: https://idp.example.com/application/o/tracker/
    clientId: tracker
```

The PostgreSQL secret must be in the Tracker release namespace. Use Crunchy's
direct `uri` for migrations, not a PgBouncer URI. If the cluster uses another
schema layout, set `externalDatabase.schema` explicitly and provision that
schema with `CREATE` privileges for the application role. When the operator CA
is not mounted into the pod, set `externalDatabase.sslInsecure: true` so the
app sets `DATABASE_SSL_INSECURE=1`. The default remains certificate verification.

The app secret must contain `auth-secret` and `auth-oidc-client-secret`.
`app.appBaseUrl` must be the public HTTPS origin; register
`https://tracker.example.com/api/auth/callback/oidc` with the IdP.

**CloudNativePG / Postgres 15+:** the same role-schema behavior works where
the role owns its schema. Override with `externalDatabase.schema` only if the
cluster uses a different schema name.

## Recurring scheduler

The chart enables a daily recurring-generation CronJob by default. The CronJob
calls `http://<service>:3000/api/internal/recurring/run-all` inside the cluster
with a bearer `SCHEDULER_SECRET`. Requests that arrive on the public app origin
(`APP_BASE_URL` / `AUTH_URL`) receive 404 before the secret is checked, so the
route is not usable through Ingress or Gateway even when those expose path `/`.
The secret is not an application login or browser-facing credential.

When no scheduler secret is configured, the chart creates
`<release>-tracker-scheduler` with a random token on the first install or
upgrade. Later upgrades reuse the existing Kubernetes Secret, so the token does
not rotate. No scheduler values are required for an upgrade from 1.0.x.

To manage the token outside Helm, create a Secret with a `scheduler-secret` key
and set:

```yaml
recurringScheduler:
  existingSecret: tracker-scheduler
  secretKey: scheduler-secret
```

Set `recurringScheduler.enabled=false` to disable the CronJob. The application
remains available, but recurring rules will not generate automatically.

## Switching database modes

Switching bundled ↔ external does **not** auto-migrate data. Back up and restore manually.

## Values contract

See [helm-values.yaml](../../specs/006-helm-k8s-deploy/contracts/helm-values.yaml).

## Upgrade

```bash
helm upgrade tracker oci://ghcr.io/<owner>/charts/tracker --version NEW -n tracker -f my-values.yaml
```

### Upgrade from 1.0.x

Upgrade to chart 1.1.1 or later with your existing values. The scheduler Secret
and CronJob are created automatically. Pin `image.tag` to the compatible
application image version; use `recurringScheduler.enabled=false` only when you
intentionally do not want automatic recurring generation.
