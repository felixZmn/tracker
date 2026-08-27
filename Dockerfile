# syntax=docker/dockerfile:1
# Multi-stage build: hoisted pnpm install inside Docker so Next standalone and
# Prisma CLI resolve like a normal node_modules tree (no host-side flatten).

FROM node:26-bookworm-slim AS build

RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g pnpm@11.20.0

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY . .
# Hoisted only for the image build — keeps local workspace pnpm isolated.
# pnpm 11 reads nodeLinker from pnpm-workspace.yaml (repo .npmrc is credentials-only).
RUN printf '%s\n' \
      'packages:' \
      '  - "."' \
      '' \
      'nodeLinker: hoisted' \
      '' \
      'allowBuilds:' \
      '  "@prisma/client": true' \
      '  "@prisma/engines": true' \
      '  prisma: true' \
      '  esbuild: true' \
      '  sharp: true' \
      '  unrs-resolver: true' \
      > pnpm-workspace.yaml \
  && pnpm install --frozen-lockfile \
  && pnpm exec prisma generate \
  && pnpm build \
  && test -d node_modules/prisma \
  && test -d node_modules/@prisma/client \
  && test -d node_modules/@prisma/engines \
  && test ! -L node_modules/next \
  && if [ ! -f node_modules/.prisma/client/default.js ]; then \
       generated="$(find node_modules -path '*/.prisma/client/default.js' | head -1)"; \
       test -n "$generated"; \
       mkdir -p node_modules/.prisma; \
       cp -a "$(dirname "$generated")" node_modules/.prisma/client; \
     fi \
  && test -f node_modules/.prisma/client/default.js \
  && node <<'EOF'
const fs = require("fs");
const path = require("path");
const srcRoot = path.join(process.cwd(), "node_modules");
const destRoot = path.join(process.cwd(), "prisma-runtime/node_modules");
fs.mkdirSync(destRoot, { recursive: true });
const seen = new Set();

function copyPkg(name) {
  if (seen.has(name)) return;
  seen.add(name);
  const src = path.join(srcRoot, ...name.split("/"));
  const dest = path.join(destRoot, ...name.split("/"));
  if (!fs.existsSync(src)) {
    throw new Error(`missing package for prisma runtime: ${name}`);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
  const pkg = JSON.parse(fs.readFileSync(path.join(src, "package.json"), "utf8"));
  for (const dep of Object.keys({
    ...(pkg.dependencies || {}),
    ...(pkg.optionalDependencies || {}),
  })) {
    copyPkg(dep);
  }
}

copyPkg("prisma");
copyPkg("@prisma/client");
fs.mkdirSync(path.join(destRoot, ".prisma"), { recursive: true });
fs.cpSync(
  path.join(srcRoot, ".prisma/client"),
  path.join(destRoot, ".prisma/client"),
  { recursive: true },
);
console.log("prisma-runtime packages:", [...seen].sort().join(", "));
EOF

FROM node:26-bookworm-slim AS runner

RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs nextjs

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Next standalone server + traced production deps
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=build --chown=nextjs:nodejs /app/public ./public

# Prisma schema/migrations + CLI runtime (prisma + transitive deps + generated client)
COPY --from=build --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=build --chown=nextjs:nodejs /app/prisma-runtime/node_modules/ ./node_modules/

COPY --from=build --chown=nextjs:nodejs /app/scripts/docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x /app/docker-entrypoint.sh

USER nextjs
EXPOSE 3000
ENTRYPOINT ["/app/docker-entrypoint.sh"]
