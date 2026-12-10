#!/bin/sh
set -eu

# Percent-encode a string for use in a PostgreSQL URI userinfo / path segment.
# Uses Python when available (standard in the app image); falls back to sed for
# a conservative ASCII set if Python is missing.
uri_encode() {
  if command -v python3 >/dev/null 2>&1; then
    URI_ENCODE_VALUE="$1" python3 -c 'import os,urllib.parse; print(urllib.parse.quote(os.environ["URI_ENCODE_VALUE"], safe=""))'
  else
    printf '%s' "$1" | sed -e 's/%/%25/g' -e 's/@/%40/g' -e 's/:/%3A/g' -e 's/\//%2F/g' -e 's/#/%23/g' -e 's/?/%3F/g' -e 's/ /%20/g'
  fi
}

append_query_param() {
  key="$1"
  value="$2"
  case "${DATABASE_URL}" in
    *"?"${key}"="*|*"&"${key}"="*) return 0 ;;
  esac
  case "${DATABASE_URL}" in
    *\?*) export DATABASE_URL="${DATABASE_URL}&${key}=${value}" ;;
    *) export DATABASE_URL="${DATABASE_URL}?${key}=${value}" ;;
  esac
}

# Role name from a Postgres URI (CNPG app schemas are named after the role).
database_role() {
  DATABASE_URL="$1" node -e '
    const raw = process.env.DATABASE_URL || "";
    try {
      const u = new URL(raw.replace(/^postgres(ql)?:/i, "http:"));
      if (!u.username) process.exit(1);
      process.stdout.write(decodeURIComponent(u.username));
    } catch {
      process.exit(1);
    }
  '
}

# Build DATABASE_URL from discrete Postgres parts when not provided (bundled DB).
if [ -z "${DATABASE_URL:-}" ] && [ -n "${POSTGRES_PASSWORD:-}" ]; then
  POSTGRES_USER="${POSTGRES_USER:-tracker}"
  POSTGRES_HOST="${POSTGRES_HOST:-localhost}"
  POSTGRES_PORT="${POSTGRES_PORT:-5432}"
  POSTGRES_DB="${POSTGRES_DB:-tracker}"
  ENC_USER="$(uri_encode "$POSTGRES_USER")"
  ENC_PASS="$(uri_encode "$POSTGRES_PASSWORD")"
  ENC_DB="$(uri_encode "$POSTGRES_DB")"
  export DATABASE_URL="postgresql://${ENC_USER}:${ENC_PASS}@${POSTGRES_HOST}:${POSTGRES_PORT}/${ENC_DB}"
fi

if [ -z "${DATABASE_URL:-}" ]; then
  echo "error: DATABASE_URL is not set" >&2
  exit 1
fi

# Pin Prisma to the role-owned schema (CNPG: role "tracker" → schema "tracker").
# Forcing schema=public breaks fresh CNPG installs: the role cannot CREATE on public.
if [ -n "${PRISMA_SCHEMA_NAME:-}" ]; then
  PRISMA_SCHEMA="$PRISMA_SCHEMA_NAME"
elif [ -n "${POSTGRES_USER:-}" ]; then
  PRISMA_SCHEMA="$POSTGRES_USER"
else
  PRISMA_SCHEMA="$(database_role "$DATABASE_URL" || true)"
fi
if [ -z "${PRISMA_SCHEMA:-}" ]; then
  PRISMA_SCHEMA="public"
fi

# Reject hostile schema identifiers before interpolating into SQL.
case "${PRISMA_SCHEMA}" in
  ''|*[!a-zA-Z0-9_]*)
    echo "error: PRISMA_SCHEMA_NAME / role schema must match [A-Za-z0-9_]+" >&2
    exit 1
    ;;
esac

if [ "${NODE_ENV:-}" = "production" ]; then
  if [ -z "${AUTH_SECRET:-}" ] || [ "${AUTH_SECRET}" = "generate-a-long-random-secret" ] || [ "${AUTH_SECRET}" = "dev-only-change-me" ]; then
    echo "error: AUTH_SECRET is missing or a placeholder — OIDC login will fail. Set app.existingSecret (key auth-secret)." >&2
    exit 1
  fi
  if [ -z "${AUTH_OIDC_ISSUER:-}" ] || [ -z "${AUTH_OIDC_CLIENT_ID:-}" ] || [ -z "${AUTH_OIDC_CLIENT_SECRET:-}" ]; then
    echo "error: AUTH_OIDC_ISSUER, AUTH_OIDC_CLIENT_ID, and AUTH_OIDC_CLIENT_SECRET are required for login." >&2
    exit 1
  fi
  if [ -z "${AUTH_URL:-}" ]; then
    echo "error: AUTH_URL is unset. Set app.appBaseUrl to the public https origin." >&2
    exit 1
  fi
fi

if [ ! -f ./node_modules/prisma/build/index.js ]; then
  echo "error: prisma CLI not found in image" >&2
  exit 1
fi

# Create the app schema before pinning it on DATABASE_URL (CNPG already has it;
# bundled Postgres may only have public). Prisma 7 reads DATABASE_URL from
# prisma.config.ts (process.env) — --url was removed from db execute.
echo "Ensuring Prisma schema \"${PRISMA_SCHEMA}\" exists..."
printf 'CREATE SCHEMA IF NOT EXISTS "%s";\n' "$PRISMA_SCHEMA" \
  | node ./node_modules/prisma/build/index.js db execute --stdin

append_query_param schema "$PRISMA_SCHEMA"
echo "Prisma schema: ${PRISMA_SCHEMA}"

# CNPG / managed Postgres reject cleartext (28000 → Prisma P1010). Pin TLS for
# non-local hosts unless the URL or DATABASE_SSLMODE already chose a mode.
# Bundled Bitnami sets DATABASE_SSLMODE=disable.
db_host="$(
  DATABASE_URL="$DATABASE_URL" node -e '
    const raw = process.env.DATABASE_URL || "";
    try {
      const u = new URL(raw.replace(/^postgres(ql)?:/i, "http:"));
      process.stdout.write(decodeURIComponent(u.hostname || ""));
    } catch {}
  '
)"
sslmode_env="$(printf '%s' "${DATABASE_SSLMODE:-${PGSSLMODE:-}}" | tr '[:upper:]' '[:lower:]')"
case "${DATABASE_URL}" in
  *\?sslmode=*|*[\&]sslmode=*) ;;
  *)
    if [ -n "$sslmode_env" ]; then
      append_query_param sslmode "$sslmode_env"
    else
      case "$db_host" in
        localhost|127.0.0.1|::1|"") ;;
        *) append_query_param sslmode require ;;
      esac
    fi
    ;;
esac

echo "Running prisma migrate deploy..."
node ./node_modules/prisma/build/index.js migrate deploy

echo "Starting Next.js server..."
exec node server.js
