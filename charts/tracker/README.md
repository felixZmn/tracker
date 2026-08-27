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
| `postgresql.enabled` | `true` | Bundled Bitnami PostgreSQL with durable PVC |
| `postgresql.primary.persistence.enabled` | `true` | Data survives pod restarts |

**At most one** of `ingress.enabled` / `gateway.enabled` may be true. Both false = ClusterIP-only (supported).

## Versioning

App image and Helm chart are released **separately** via manual git tags:

| Artifact | Steps |
|----------|--------|
| Image | `git tag vX.Y.Z && git push origin vX.Y.Z` → CI pushes `ghcr.io/<owner>/tracker:X.Y.Z` |
| Chart | Set `version` in `Chart.yaml`, merge, then `git tag chart-X.Y.Z && git push origin chart-X.Y.Z` |

The chart tag semver must match `Chart.yaml` `version` or the chart-release workflow fails. Set `image.tag` / `appVersion` to the app image you want the chart to run.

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

For external DB: `postgresql.enabled=false` and `externalDatabase.existingSecret` with key `database-url` (full `DATABASE_URL`).

## Switching database modes

Switching bundled ↔ external does **not** auto-migrate data. Back up and restore manually.

## Values contract

See [helm-values.yaml](../../specs/006-helm-k8s-deploy/contracts/helm-values.yaml).

## Upgrade

```bash
helm upgrade tracker oci://ghcr.io/<owner>/charts/tracker --version NEW -n tracker -f my-values.yaml
```
