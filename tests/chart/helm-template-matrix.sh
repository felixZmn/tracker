#!/usr/bin/env bash
# Chart template matrix for tracker Helm chart (US1/US2).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CHART="${ROOT}/charts/tracker"
TMPDIR="${TMPDIR:-/tmp}"
OUT="${TMPDIR}/tracker-helm-matrix-$$"
mkdir -p "${OUT}"
AUTH_ARGS=(
  --set app.existingSecret=tracker-app
  --set app.appBaseUrl=https://tracker.example.com
  --set app.oidc.issuer=https://idp.example.com/application/o/tracker/
  --set app.oidc.clientId=tracker
)

cleanup() { rm -rf "${OUT}"; }
trap cleanup EXIT

echo "==> helm dependency build/update"
if ls "${CHART}/charts"/postgresql-*.tgz >/dev/null 2>&1; then
  echo "Using vendored chart archive(s) in ${CHART}/charts"
elif ! helm dependency update "${CHART}"; then
  fail "helm dependency update failed and no local postgresql-*.tgz present"
fi

echo "==> helm lint"
helm lint "${CHART}" --set postgresql.auth.password=testpass "${AUTH_ARGS[@]}"

pass() { echo "OK: $*"; }
fail() { echo "FAIL: $*" >&2; exit 1; }

echo "==> defaults (ClusterIP + bundled DB, no Ingress/HTTPRoute)"
helm template test "${CHART}" --set postgresql.auth.password=testpass "${AUTH_ARGS[@]}" >"${OUT}/default.yaml"
grep -q 'kind: Deployment' "${OUT}/default.yaml" || fail "missing Deployment"
grep -q 'kind: Service' "${OUT}/default.yaml" || fail "missing Service"
grep -q 'type: ClusterIP' "${OUT}/default.yaml" || fail "Service not ClusterIP"
grep -q 'kind: Ingress' "${OUT}/default.yaml" && fail "unexpected Ingress on defaults"
grep -q 'kind: HTTPRoute' "${OUT}/default.yaml" && fail "unexpected HTTPRoute on defaults"
grep -qi 'postgresql\|Postgres' "${OUT}/default.yaml" || fail "expected postgresql subchart resources"
grep -q 'name: DATABASE_SSLMODE' "${OUT}/default.yaml" || fail "bundled DB missing DATABASE_SSLMODE"
grep -q 'value: "disable"' "${OUT}/default.yaml" || fail "bundled Bitnami should disable TLS"
APP_VER="$(grep -E '^appVersion:' "${CHART}/Chart.yaml" | awk '{print $2}' | tr -d '"')"
grep -q "ghcr.io/felixzmn/tracker:${APP_VER}" "${OUT}/default.yaml" || fail "default image tag should fall back to Chart.AppVersion (${APP_VER})"
pass "defaults"

echo "==> ingress only"
helm template test "${CHART}" \
  --set postgresql.auth.password=testpass \
  "${AUTH_ARGS[@]}" \
  --set ingress.enabled=true >"${OUT}/ingress.yaml"
grep -q 'kind: Ingress' "${OUT}/ingress.yaml" || fail "missing Ingress"
grep -q 'kind: HTTPRoute' "${OUT}/ingress.yaml" && fail "unexpected HTTPRoute with ingress"
pass "ingress"

echo "==> gateway only"
helm template test "${CHART}" \
  --set postgresql.auth.password=testpass \
  "${AUTH_ARGS[@]}" \
  --set gateway.enabled=true \
  --set 'gateway.parentRefs[0].name=my-gateway' \
  --set 'gateway.parentRefs[0].namespace=default' >"${OUT}/gateway.yaml"
grep -q 'kind: HTTPRoute' "${OUT}/gateway.yaml" || fail "missing HTTPRoute"
grep -q 'kind: Ingress' "${OUT}/gateway.yaml" && fail "unexpected Ingress with gateway"
pass "gateway"

echo "==> dual exposure must fail"
if helm template test "${CHART}" \
  --set postgresql.auth.password=testpass \
  "${AUTH_ARGS[@]}" \
  --set ingress.enabled=true \
  --set gateway.enabled=true >"${OUT}/dual.yaml" 2>"${OUT}/dual.err"; then
  fail "dual ingress+gateway should have failed"
fi
if ! grep -Eiq 'ingress\.enabled and gateway\.enabled|cannot both be true|values don.t meet the specifications|allOf. failed|/ingress/enabled' "${OUT}/dual.err"; then
  fail "dual exposure error message missing"
fi
pass "dual rejected"

echo "==> external DB success (no postgresql workload)"
helm template test "${CHART}" \
  --set postgresql.enabled=false \
  "${AUTH_ARGS[@]}" \
  --set externalDatabase.existingSecret=tracker-db >"${OUT}/extdb.yaml"
grep -qi 'bitnami/postgresql\|kind: StatefulSet' "${OUT}/extdb.yaml" && fail "unexpected bundled DB workload"
# Bitnami may still not appear; ensure no Release-named postgresql primary manifests from subchart
if grep -E 'name: test-postgresql$' "${OUT}/extdb.yaml" >/dev/null 2>&1; then
  fail "postgresql resources present when disabled"
fi
pass "external DB"

echo "==> external DB missing secret must fail"
if helm template test "${CHART}" \
  --set postgresql.enabled=false \
  "${AUTH_ARGS[@]}" >"${OUT}/extdb-bad.yaml" 2>"${OUT}/extdb-bad.err"; then
  fail "external DB without secret should have failed"
fi
grep -qi 'externalDatabase.existingSecret' "${OUT}/extdb-bad.err" || fail "missing-secret error message missing"
pass "external DB missing secret rejected"

echo "==> AUTH_URL is set from appBaseUrl; AUTH_TRUST_HOST always on"
helm template test "${CHART}" \
  --set postgresql.auth.password=testpass \
  "${AUTH_ARGS[@]}" >"${OUT}/authurl.yaml"
grep -q 'name: AUTH_URL' "${OUT}/authurl.yaml" || fail "missing AUTH_URL"
grep -q 'value: "https://tracker.example.com"' "${OUT}/authurl.yaml" || fail "AUTH_URL should equal appBaseUrl"
grep -q 'name: APP_BASE_URL' "${OUT}/authurl.yaml" || fail "missing APP_BASE_URL"
grep -q 'name: AUTH_TRUST_HOST' "${OUT}/authurl.yaml" || fail "missing AUTH_TRUST_HOST"
grep -q 'value: "true"' "${OUT}/authurl.yaml" || fail "AUTH_TRUST_HOST should be true"
pass "AUTH_URL from appBaseUrl"

echo "==> Crunchy PGO direct URI and role schema"
helm template test "${CHART}" \
  --set postgresql.enabled=false \
  --set externalDatabase.existingSecret=tracker-pguser-tracker \
  --set externalDatabase.existingSecretKey=uri \
  --set externalDatabase.schema=tracker \
  "${AUTH_ARGS[@]}" >"${OUT}/crunchy.yaml"
grep -A4 'name: DATABASE_URL' "${OUT}/crunchy.yaml" | grep -q 'name: "tracker-pguser-tracker"' || fail "Crunchy DB secret missing"
grep -A4 'name: DATABASE_URL' "${OUT}/crunchy.yaml" | grep -q 'key: "uri"' || fail "Crunchy DB URI key missing"
grep -q 'name: PRISMA_SCHEMA_NAME' "${OUT}/crunchy.yaml" || fail "Crunchy schema override missing"
grep -q 'value: "tracker"' "${OUT}/crunchy.yaml" || fail "Crunchy schema value missing"
grep -q 'name: DATABASE_SSLMODE' "${OUT}/crunchy.yaml" || fail "Crunchy DATABASE_SSLMODE missing"
grep -q 'value: "require"' "${OUT}/crunchy.yaml" || fail "Crunchy should require TLS"
grep -q 'name: DATABASE_SSL_INSECURE' "${OUT}/crunchy.yaml" && fail "Crunchy must not set DATABASE_SSL_INSECURE by default"
pass "Crunchy PGO"

echo "==> external DB sslInsecure sets DATABASE_SSL_INSECURE"
helm template test "${CHART}" \
  --set postgresql.enabled=false \
  --set externalDatabase.existingSecret=tracker-pguser-tracker \
  --set externalDatabase.existingSecretKey=uri \
  --set externalDatabase.sslInsecure=true \
  "${AUTH_ARGS[@]}" >"${OUT}/ssl-insecure.yaml"
grep -q 'name: DATABASE_SSL_INSECURE' "${OUT}/ssl-insecure.yaml" || fail "sslInsecure missing DATABASE_SSL_INSECURE"
grep -A1 'name: DATABASE_SSL_INSECURE' "${OUT}/ssl-insecure.yaml" | grep -q 'value: "1"' || fail "DATABASE_SSL_INSECURE should be 1"
pass "external DB sslInsecure"

echo "==> incomplete auth must fail"
if helm template test "${CHART}" --set postgresql.auth.password=testpass >"${OUT}/auth-bad.yaml" 2>"${OUT}/auth-bad.err"; then
  fail "missing auth configuration should have failed"
fi
grep -qi 'app.existingSecret' "${OUT}/auth-bad.err" || fail "missing auth error message missing"
pass "incomplete auth rejected"

echo "==> HTTP app base URL must fail"
if helm template test "${CHART}" \
  --set postgresql.auth.password=testpass \
  --set app.existingSecret=tracker-app \
  --set app.appBaseUrl=http://tracker.example.com \
  --set app.oidc.issuer=https://idp.example.com/application/o/tracker/ \
  --set app.oidc.clientId=tracker >"${OUT}/auth-http.yaml" 2>"${OUT}/auth-http.err"; then
  fail "HTTP app base URL should have failed"
fi
grep -qi 'app.appBaseUrl' "${OUT}/auth-http.err" || fail "invalid app base URL error message missing"
pass "HTTP app base URL rejected"

echo "==> recurring scheduler enabled with inline secret"
helm template test "${CHART}" \
  --set postgresql.auth.password=testpass \
  "${AUTH_ARGS[@]}" \
  --set recurringScheduler.enabled=true \
  --set recurringScheduler.secret.create=true \
  --set recurringScheduler.secret.value=test-scheduler-secret >"${OUT}/scheduler.yaml"
grep -q 'kind: CronJob' "${OUT}/scheduler.yaml" || fail "missing CronJob when scheduler enabled"
grep -q 'recurring-scheduler' "${OUT}/scheduler.yaml" || fail "missing recurring-scheduler name"
grep -q '0 5 \* \* \*' "${OUT}/scheduler.yaml" || fail "missing default schedule"
grep -q 'SCHEDULER_SECRET' "${OUT}/scheduler.yaml" || fail "missing SCHEDULER_SECRET env"
pass "recurring scheduler"

echo "==> recurring scheduler enabled without secret auto-provisions one"
helm template test "${CHART}" \
  --set postgresql.auth.password=testpass \
  "${AUTH_ARGS[@]}" \
  --set recurringScheduler.enabled=true >"${OUT}/scheduler-auto.yaml"
grep -q 'kind: Secret' "${OUT}/scheduler-auto.yaml" || fail "missing generated scheduler Secret"
grep -q 'name: test-tracker-scheduler' "${OUT}/scheduler-auto.yaml" || fail "missing generated scheduler Secret name"
grep -q 'kind: CronJob' "${OUT}/scheduler-auto.yaml" || fail "missing CronJob with auto-provisioned secret"
pass "scheduler secret auto-provisioned"

echo "All helm template matrix checks passed."
