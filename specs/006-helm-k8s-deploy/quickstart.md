# Quickstart: Validate Helm deploy & release packaging

> **Superseded for releases:** Current publishing is documented in [`specs/021-auto-release-on-main/`](../021-auto-release-on-main/). This historical quickstart still describes the original Helm packaging checks.

Validation guide for `006-helm-k8s-deploy`. Prove chart variants, private OCI contracts, Renovate policy, auth packaging, upgrade smoke, and release path filters without changing application money math.

## Prerequisites

- Helm 3.14+
- Docker (or compatible) for image build
- `kubectl` access to a cluster **or** use `helm template` only for offline checks
- GitHub repo permissions for ghcr.io package write (for publish path)
- pnpm + Node 26 for app build (as today)

See also: [helm-values.yaml](./contracts/helm-values.yaml), [oci-artifacts.md](./oci-artifacts.md), [renovate-policy.md](./contracts/renovate-policy.md), [data-model.md](./data-model.md), [tests/chart/](../../tests/chart/) (once implemented).

## 1. Chart lint & template matrix (no cluster)

```bash
helm dependency update charts/tracker
helm lint charts/tracker
./tests/chart/helm-template-matrix.sh   # preferred once T015/T022 exist

# Defaults: ClusterIP + bundled durable DB, no Ingress/Gateway
helm template test charts/tracker --debug >/tmp/tracker-default.yaml
# Expect: Deployment, Service ClusterIP, postgresql resources; no Ingress/HTTPRoute

# Ingress only
helm template test charts/tracker --set ingress.enabled=true >/tmp/tracker-ingress.yaml

# Gateway only
helm template test charts/tracker \
  --set gateway.enabled=true \
  --set gateway.parentRefs[0].name=my-gateway \
  --set gateway.parentRefs[0].namespace=default >/tmp/tracker-gateway.yaml

# External DB
helm template test charts/tracker \
  --set postgresql.enabled=false \
  --set externalDatabase.existingSecret=tracker-db >/tmp/tracker-extdb.yaml
# Expect: no postgresql workload templates

# Missing external secret must fail
helm template test charts/tracker \
  --set postgresql.enabled=false && echo "FAIL: should reject" || echo "OK: rejected"

# Dual exposure must fail (at most one of Ingress/Gateway; neither is OK)
helm template test charts/tracker \
  --set ingress.enabled=true \
  --set gateway.enabled=true && echo "FAIL: should reject" || echo "OK: rejected"
```

## 2. Health & auth packaging (SC-006 / SR-003)

```bash
pnpm test:unit -- tests/unit/health.test.ts
pnpm exec vitest run tests/integration/packaging-authz.test.ts
# Expect: /api/health has no ledger/expense payload; unauthenticated expense API denied
```

## 3. Image build (local)

```bash
docker build -t tracker:local .
# Expect: successful build with Next standalone + Prisma engine present
```

## 4. Helm upgrade smoke (US1 acceptance #4)

Offline (no registry):

```bash
helm template test charts/tracker --set image.tag=0.1.0 >/tmp/tracker-v1.yaml
helm template test charts/tracker --set image.tag=0.1.1 >/tmp/tracker-v2.yaml
# Expect: both render cleanly (simulates upgrade values change without reinstalling from scratch)
```

On a cluster (when chart is published):

```bash
helm upgrade --install tracker oci://ghcr.io/OWNER/charts/tracker --version OLD --namespace tracker -f my-values.yaml
helm upgrade tracker oci://ghcr.io/OWNER/charts/tracker --version NEW --namespace tracker -f my-values.yaml
# Expect: upgrade succeeds without `helm uninstall`
```

## 5. Optional: install on a cluster

```bash
# Login to private ghcr (after first release exists)
echo "$GHCR_TOKEN" | helm registry login ghcr.io -u USER --password-stdin
kubectl create namespace tracker --dry-run=client -o yaml | kubectl apply -f -
# Create secrets for AUTH_* / OIDC / pull secret per chart docs

helm upgrade --install tracker oci://ghcr.io/OWNER/charts/tracker \
  --version VERSION \
  --namespace tracker \
  -f my-values.yaml

kubectl -n tracker port-forward svc/tracker 3000:3000
curl -sS -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3000/api/health
# Expect: 200 from health; sign-in for app UI; expense APIs not anonymously readable
```

**External DB check**: install with `postgresql.enabled=false` + secret; confirm no postgres pods from the chart.

## 6. Bundled DB restart durability (SC-003a)

Follow `tests/chart/db-restart-check.md` or:

```bash
./tests/chart/db-restart-check.sh
# Expect: after deleting the postgres pod, previously written data (or migrated schema) remains once Ready
```

Manual outline: write data (or confirm migrate applied) → `kubectl delete pod` for postgres → wait Ready → confirm data still present.

## 7. Renovate & release path

### Policy (SC-004 / FR-010–013)

```bash
pnpm exec vitest run tests/chart/renovate-policy.test.ts
# Or: review renovate.json against contracts/renovate-policy.md
```

**SC-004 validation steps**:

1. Confirm the weekly Monday cron in `.github/workflows/renovate.yml`, `schedule: ["at any time"]` in `renovate.json`, `RENOVATE_DOCKER_MAX_PAGES=10`, and managers (npm, docker, docker-compose, github-actions, helm).
2. Confirm minor/patch automerge enabled; majors **not** automerged; blocked majors stay held (`typescript` `<7`, Renovate workflow Node `24`, Docker `postgres` `<19`) (`tests/chart/renovate-policy.test.ts` must pass).
3. Simulated or real check: open/observe a minor/patch Renovate PR with green CI and verify automerge is configured (`automerge: true` / platform automerge in `renovate.json` packageRules). After the first real Renovate PR merges automatically, note it in the release or ops log — config assertion (step 2) is the required automated gate for CI.

### Auto-release on main

```bash
pnpm exec vitest run tests/chart/release-on-main.test.ts tests/chart/compute-next-version.test.ts
# Expect: ci.yml publishes on push to main (shipping paths); no v*.*.* tag trigger
# Expect: no auto-on-main release.yml / chart-release.yml
```

See [oci-artifacts.md](./contracts/oci-artifacts.md) and
[`specs/021-auto-release-on-main/`](../021-auto-release-on-main/).

- Merge to `main` with shipping-path changes → CI publishes image + chart, then creates `vX.Y.Z`.
- Docs-only / `[skip release]` / `.github`-only changes → no publish.
- Force-fail test (optional): revoke registry write and confirm publish fails.

## 8. Regression expectations (constitution)

- Chart install does **not** expose expense APIs without Auth.js session / OIDC (section 2 + curl checks).
- No float money changes; existing unit tests still pass: `pnpm test:unit`.

## Done when

- [ ] Template matrix behaviors match contracts
- [ ] Dual Ingress+Gateway rejected; ClusterIP-only (neither) accepted
- [ ] External DB mode creates no bundled DB workload; missing secret rejected
- [ ] Health/auth packaging tests pass (SC-006)
- [ ] Image builds
- [ ] Upgrade smoke documented/executed (section 4)
- [ ] Bundled DB restart check procedure available (SC-003a); run when cluster available
- [ ] Renovate policy tests pass; SC-004 validation steps reviewed
- [ ] Tag-driven release workflow checks pass
- [ ] (When credentials available) private chart/image pull + install works
