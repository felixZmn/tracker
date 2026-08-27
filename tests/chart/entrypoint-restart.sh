#!/usr/bin/env bash
# Run the real container entrypoint twice against a CNPG-like Postgres
# (role-named empty schema + search_path=tracker). First start must apply
# migrations; second start must succeed as a no-op (schema=public pin).
set -euo pipefail

IMAGE="${1:-tracker:ci}"
NETWORK="tracker-ep-net-$$"
PG_NAME="tracker-ep-pg-$$"
APP_NAME="tracker-ep-app-$$"
DB_NAME="tracker_cnpg_test"
PG_USER="tracker"
PG_PASS="tracker"

cleanup() {
  docker rm -f "$APP_NAME" >/dev/null 2>&1 || true
  docker rm -f "$PG_NAME" >/dev/null 2>&1 || true
  docker network rm "$NETWORK" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker network create "$NETWORK" >/dev/null

docker run -d --name "$PG_NAME" --network "$NETWORK" \
  -e POSTGRES_USER="$PG_USER" \
  -e POSTGRES_PASSWORD="$PG_PASS" \
  -e POSTGRES_DB="$DB_NAME" \
  postgres:16 >/dev/null

echo "Waiting for Postgres..."
for _ in $(seq 1 30); do
  if docker exec "$PG_NAME" pg_isready -U "$PG_USER" -d "$DB_NAME" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
docker exec "$PG_NAME" pg_isready -U "$PG_USER" -d "$DB_NAME" >/dev/null

# CNPG-like layout: empty role schema first on search_path; tables live in public.
docker exec "$PG_NAME" psql -U "$PG_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 -c "
CREATE SCHEMA IF NOT EXISTS tracker AUTHORIZATION ${PG_USER};
ALTER ROLE ${PG_USER} IN DATABASE ${DB_NAME} SET search_path TO tracker;
ALTER DATABASE ${DB_NAME} SET search_path TO tracker;
"

# Stub server.js so entrypoint exits after migrate instead of hosting forever.
STUB_DIR="$(mktemp -d "${TMPDIR:-/tmp}/tracker-ep-stub.XXXXXX")"
printf 'console.log("STUB_SERVER_OK");\n' >"$STUB_DIR/server.js"

AUTH_ENV=(
  -e NODE_ENV=production
  -e AUTH_SECRET=test-secret-not-a-placeholder-value-at-least-32-chars
  -e AUTH_OIDC_ISSUER=https://issuer.example/application/o/tracker/
  -e AUTH_OIDC_CLIENT_ID=client-id
  -e AUTH_OIDC_CLIENT_SECRET=client-secret
  -e AUTH_URL=https://tracker.example
  -e "DATABASE_URL=postgresql://${PG_USER}:${PG_PASS}@${PG_NAME}:5432/${DB_NAME}"
)

run_entrypoint() {
  docker run --rm --name "$APP_NAME" --network "$NETWORK" \
    "${AUTH_ENV[@]}" \
    -v "$STUB_DIR/server.js:/app/server.js:ro" \
    "$IMAGE"
}

echo "=== entrypoint start #1 (empty DB) ==="
first="$(run_entrypoint)"
printf '%s\n' "$first"
echo "$first" | grep -Eq 'Applying migration|All migrations have been successfully applied'
echo "$first" | grep -q 'STUB_SERVER_OK'
! echo "$first" | grep -q 'already exists'

echo "=== entrypoint start #2 (restart) ==="
second="$(run_entrypoint)"
printf '%s\n' "$second"
echo "$second" | grep -q 'No pending migrations to apply'
echo "$second" | grep -q 'STUB_SERVER_OK'
! echo "$second" | grep -q 'already exists'
! echo "$second" | grep -q 'Invariant violation'

echo "entrypoint-restart-ok"
rm -rf "$STUB_DIR"
