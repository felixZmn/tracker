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

# Build DATABASE_URL from discrete Postgres parts when not provided (bundled DB).
if [ -z "${DATABASE_URL:-}" ] && [ -n "${POSTGRES_PASSWORD:-}" ]; then
  POSTGRES_USER="${POSTGRES_USER:-tracker}"
  POSTGRES_HOST="${POSTGRES_HOST:-localhost}"
  POSTGRES_PORT="${POSTGRES_PORT:-5432}"
  POSTGRES_DB="${POSTGRES_DB:-tracker}"
  ENC_USER="$(uri_encode "$POSTGRES_USER")"
  ENC_PASS="$(uri_encode "$POSTGRES_PASSWORD")"
  ENC_DB="$(uri_encode "$POSTGRES_DB")"
  export DATABASE_URL="postgresql://${ENC_USER}:${ENC_PASS}@${POSTGRES_HOST}:${POSTGRES_PORT}/${ENC_DB}?schema=public"
fi

if [ -z "${DATABASE_URL:-}" ]; then
  echo "error: DATABASE_URL is not set" >&2
  exit 1
fi

# Prisma migrate reads the `schema` query param. CNPG role URIs usually omit
# it; without the pin, migrate lists the empty user-named schema and fails
# when creating the migrations table that already lives in public.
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

append_query_param schema public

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
    echo "warning: AUTH_URL is unset; OIDC callbacks may use the in-cluster URL. Set app.appBaseUrl to the public origin." >&2
  fi
fi

echo "Running prisma migrate deploy..."
if [ -f ./node_modules/prisma/build/index.js ]; then
  node ./node_modules/prisma/build/index.js migrate deploy
else
  echo "error: prisma CLI not found in image" >&2
  exit 1
fi

echo "Starting Next.js server..."
exec node server.js
