# Bundled PostgreSQL restart durability check (SC-003a)

## Purpose

Prove that with `postgresql.enabled=true` and persistence enabled, application data survives a postgres pod delete/reschedule.

## Prerequisites

- Working cluster with a StorageClass that can bind PVCs
- Chart installed with bundled DB (see `charts/tracker/README.md`)
- `kubectl` context pointing at the release namespace

## Procedure

```bash
NAMESPACE="${NAMESPACE:-tracker}"
RELEASE="${RELEASE:-tracker}"

# Optional: ensure app has migrated / write a canary row via the app UI or psql
kubectl -n "$NAMESPACE" get pvc
kubectl -n "$NAMESPACE" get pods -l app.kubernetes.io/name=postgresql

PG_POD=$(kubectl -n "$NAMESPACE" get pods -l app.kubernetes.io/name=postgresql -o jsonpath='{.items[0].metadata.name}')
kubectl -n "$NAMESPACE" delete pod "$PG_POD"

kubectl -n "$NAMESPACE" wait --for=condition=Ready pod -l app.kubernetes.io/name=postgresql --timeout=180s

# Re-check data (psql exec or app login). Expect prior data still present.
```

Or run the helper script when a cluster is available:

```bash
./tests/chart/db-restart-check.sh
```

## Pass criteria

- Postgres pod returns to Ready
- PVC still Bound
- Previously written data (or migrated schema) remains available
