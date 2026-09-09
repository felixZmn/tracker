#!/usr/bin/env bash
# Fresh CNPG-like Postgres from empty: role-owned schema, NO CREATE on public.
# First start must migrate into the role schema; second start must be a no-op.
set -euo pipefail

IMAGE="${1:-tracker:ci}"
NETWORK="tracker-ep-net-$$"
PG_NAME="tracker-ep-pg-$$"
APP_NAME="tracker-ep-app-$$"
DB_NAME="tracker"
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

# Match CloudNativePG: role schema exists, public has no CREATE for the app role.
docker exec "$PG_NAME" psql -U "$PG_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 -c "
CREATE SCHEMA IF NOT EXISTS ${PG_USER} AUTHORIZATION ${PG_USER};
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM ${PG_USER};
ALTER ROLE ${PG_USER} IN DATABASE ${DB_NAME} SET search_path TO ${PG_USER};
ALTER DATABASE ${DB_NAME} SET search_path TO ${PG_USER};
"

STUB_DIR="$(mktemp -d "${TMPDIR:-/tmp}/tracker-ep-stub.XXXXXX")"
printf 'console.log("STUB_SERVER_OK");\n' >"$STUB_DIR/server.js"

# CNPG-style URI: no schema= query param (operator-managed secret).
AUTH_ENV=(
  -e NODE_ENV=production
  -e AUTH_SECRET=test-secret-not-a-placeholder-value-at-least-32-chars
  -e AUTH_OIDC_ISSUER=https://issuer.example/application/o/tracker/
  -e AUTH_OIDC_CLIENT_ID=client-id
  -e AUTH_OIDC_CLIENT_SECRET=client-secret
  -e AUTH_URL=https://tracker.example
  -e "DATABASE_URL=postgresql://${PG_USER}:${PG_PASS}@${PG_NAME}:5432/${DB_NAME}"
  # Plain docker Postgres has no TLS; production CNPG gets sslmode via chart/entrypoint.
  -e DATABASE_SSLMODE=disable
)

run_entrypoint() {
  docker run --rm --name "$APP_NAME" --network "$NETWORK" \
    "${AUTH_ENV[@]}" \
    -v "$STUB_DIR/server.js:/app/server.js:ro" \
    "$IMAGE"
}

echo "=== entrypoint start #1 (fresh CNPG-like, no CREATE on public) ==="
first="$(run_entrypoint)"
printf '%s\n' "$first"
echo "$first" | grep -q 'Prisma schema: tracker'
echo "$first" | grep -Eq 'Applying migration|All migrations have been successfully applied'
echo "$first" | grep -q 'STUB_SERVER_OK'
! echo "$first" | grep -q 'permission denied'
! echo "$first" | grep -q 'already exists'

# Tables must live in role schema, not public.
tables="$(docker exec "$PG_NAME" psql -U "$PG_USER" -d "$DB_NAME" -Atc \
  "SELECT n.nspname||'.'||c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relname='_prisma_migrations'")"
echo "migrations table: $tables"
echo "$tables" | grep -q '^tracker\._prisma_migrations$'

echo "=== entrypoint start #2 (restart) ==="
second="$(run_entrypoint)"
printf '%s\n' "$second"
echo "$second" | grep -q 'No pending migrations to apply'
echo "$second" | grep -q 'STUB_SERVER_OK'
! echo "$second" | grep -q 'permission denied'
! echo "$second" | grep -q 'already exists'
! echo "$second" | grep -q 'Invariant violation'

echo "entrypoint-restart-ok"
rm -rf "$STUB_DIR"
