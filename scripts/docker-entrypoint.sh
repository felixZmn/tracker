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

echo "Running prisma migrate deploy..."
if [ -x ./node_modules/.bin/prisma ]; then
  ./node_modules/.bin/prisma migrate deploy
elif [ -f ./node_modules/prisma/build/index.js ]; then
  node ./node_modules/prisma/build/index.js migrate deploy
else
  echo "error: prisma CLI not found in image dist" >&2
  exit 1
fi

echo "Starting Next.js server..."
exec node server.js
