#!/usr/bin/env bash
# SC-003a helper: delete bundled postgres pod and wait until Ready again.
set -euo pipefail

NAMESPACE="${NAMESPACE:-tracker}"
RELEASE="${RELEASE:-tracker}"

echo "Namespace=${NAMESPACE} Release=${RELEASE}"

if ! kubectl get ns "${NAMESPACE}" >/dev/null 2>&1; then
  echo "Namespace ${NAMESPACE} not found. Install the chart first, or set NAMESPACE." >&2
  exit 1
fi

PVC_COUNT=$(kubectl -n "${NAMESPACE}" get pvc --no-headers 2>/dev/null | wc -l | tr -d ' ')
if [ "${PVC_COUNT}" = "0" ]; then
  echo "No PVCs found — bundled durable storage may be missing." >&2
  exit 1
fi

echo "PVCs:"
kubectl -n "${NAMESPACE}" get pvc

SELECTOR="app.kubernetes.io/name=postgresql"
if ! kubectl -n "${NAMESPACE}" get pods -l "${SELECTOR}" --no-headers 2>/dev/null | grep -q .; then
  # Bitnami label variants
  SELECTOR="app.kubernetes.io/instance=${RELEASE},app.kubernetes.io/name=postgresql"
fi

PG_POD=$(kubectl -n "${NAMESPACE}" get pods -l "${SELECTOR}" -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || true)
if [ -z "${PG_POD}" ]; then
  echo "No postgresql pod found with selector ${SELECTOR}" >&2
  exit 1
fi

echo "Deleting postgres pod ${PG_POD}..."
kubectl -n "${NAMESPACE}" delete pod "${PG_POD}"

echo "Waiting for postgres Ready..."
kubectl -n "${NAMESPACE}" wait --for=condition=Ready pod -l "${SELECTOR}" --timeout=180s

echo "OK: postgres Ready again with PVC(s) still present (verify app data manually)."
kubectl -n "${NAMESPACE}" get pods -l "${SELECTOR}"
kubectl -n "${NAMESPACE}" get pvc
