#!/usr/bin/env bash
# Assemble dist/ for the lean packaging Dockerfile (run after pnpm build).
set -euo pipefail

ROOT="$(CDPATH="" cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

DIST="${DIST_DIR:-$ROOT/dist}"

if [ ! -d .next/standalone ]; then
  echo "error: .next/standalone missing — run 'pnpm build' (with output: 'standalone') first" >&2
  exit 1
fi
if [ ! -d .next/static ]; then
  echo "error: .next/static missing — run 'pnpm build' first" >&2
  exit 1
fi
if [ ! -d prisma ]; then
  echo "error: prisma/ directory missing" >&2
  exit 1
fi

echo "Preparing image dist at ${DIST}"
rm -rf "$DIST"
mkdir -p "$DIST"

# Next.js standalone server + traced deps
cp -a .next/standalone/. "$DIST/"

# Static assets (not included in standalone by default)
mkdir -p "$DIST/.next/static"
cp -a .next/static/. "$DIST/.next/static/"

# Public assets
if [ -d public ]; then
  mkdir -p "$DIST/public"
  cp -a public/. "$DIST/public/"
else
  mkdir -p "$DIST/public"
fi

# Prisma schema + migrations
cp -a prisma "$DIST/prisma"

# Entrypoint
cp scripts/docker-entrypoint.sh "$DIST/docker-entrypoint.sh"
chmod +x "$DIST/docker-entrypoint.sh"

# Prisma CLI + engines for migrate deploy (dereference pnpm symlinks)
mkdir -p "$DIST/node_modules"
if [ -e node_modules/prisma ]; then
  rm -rf "$DIST/node_modules/prisma"
  cp -aL node_modules/prisma "$DIST/node_modules/"
fi
if [ -e node_modules/@prisma ]; then
  rm -rf "$DIST/node_modules/@prisma"
  cp -aL node_modules/@prisma "$DIST/node_modules/"
fi

mkdir -p "$DIST/node_modules/.bin"
if [ -f "$DIST/node_modules/prisma/build/index.js" ]; then
  cat > "$DIST/node_modules/.bin/prisma" <<'EOF'
#!/usr/bin/env node
require("../prisma/build/index.js");
EOF
  chmod +x "$DIST/node_modules/.bin/prisma"
elif [ -f node_modules/.bin/prisma ]; then
  cp -aL node_modules/.bin/prisma "$DIST/node_modules/.bin/prisma" || true
fi

if [ ! -f "$DIST/server.js" ]; then
  echo "error: dist/server.js missing after standalone copy" >&2
  exit 1
fi

echo "Image dist ready ($(du -sh "$DIST" | cut -f1))"
