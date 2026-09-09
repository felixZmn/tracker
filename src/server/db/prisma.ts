import type { PoolConfig } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/src/generated/prisma/client";
import { withPrismaSchema } from "@/src/server/db/database-url";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function toHttpUrl(databaseUrl: string): URL {
  return new URL(
    databaseUrl.replace(/^postgresql:/i, "http:").replace(/^postgres:/i, "http:"),
  );
}

/**
 * Build a node-pg Pool config from a Prisma DATABASE_URL.
 *
 * Prisma 7's driver adapter talks to Postgres through `pg`, which does not
 * understand Prisma's `?schema=` query param (and is stricter about TLS than
 * the old Rust engine). Strip Prisma-only params and pass schema via adapter
 * options instead.
 *
 * SQLSTATE 28000 ("no pg_hba.conf entry … no encryption") is mapped by the
 * adapter to P1010 DatabaseAccessDenied — the usual symptom when a remote host
 * requires TLS and the client connects in cleartext.
 */
export function poolConfigFromDatabaseUrl(
  databaseUrl: string,
  schemaOverride?: string,
): { pool: PoolConfig; schema: string } {
  const url = toHttpUrl(databaseUrl);
  const schema =
    schemaOverride?.trim() ||
    url.searchParams.get("schema")?.trim() ||
    "public";

  // Prisma-only — must not reach libpq / node-pg.
  url.searchParams.delete("schema");

  const sslMode = (url.searchParams.get("sslmode") || "").toLowerCase();
  if (sslMode) {
    url.searchParams.delete("sslmode");
  }
  const sslFlag = (url.searchParams.get("ssl") || "").toLowerCase();
  if (sslFlag) {
    url.searchParams.delete("ssl");
  }

  const pool: PoolConfig = {
    connectionString: url.toString().replace(/^http:/i, "postgresql:"),
  };

  // Match Prisma 6 engine behavior: do not fail on untrusted certs unless the
  // URL explicitly asks for full verification.
  // https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7#ssl-certificate-validation-changes
  //
  // Note: do NOT auto-enable TLS for every non-local host — in-cluster Bitnami
  // Postgres is cleartext. Remote hosts that require encryption should set
  // `sslmode=require` (or `ssl=true`) on DATABASE_URL; cleartext against a
  // hostssl-only server becomes SQLSTATE 28000 → P1010 DatabaseAccessDenied.
  const wantsSsl =
    (sslMode && sslMode !== "disable") ||
    sslFlag === "true" ||
    sslFlag === "1" ||
    sslFlag === "require";

  if (wantsSsl) {
    pool.ssl =
      sslMode === "verify-full" || sslMode === "verify-ca"
        ? true
        : { rejectUnauthorized: false };
  }

  return { pool, schema };
}

function createClient(): PrismaClient {
  const raw = process.env.DATABASE_URL;
  const schemaOverride = process.env.PRISMA_SCHEMA_NAME?.trim();
  const withSchema = raw ? withPrismaSchema(raw, schemaOverride) : undefined;
  const connectionString = withSchema ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to create PrismaClient");
  }

  const { pool, schema } = poolConfigFromDatabaseUrl(
    connectionString,
    schemaOverride,
  );
  const adapter = new PrismaPg(pool, { schema });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

function getClient(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createClient();
  }
  return globalForPrisma.prisma;
}

/**
 * Lazy client so importing modules that transitively pull in prisma does not
 * require DATABASE_URL (unit tests that skip DB still import services).
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const client = getClient();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
