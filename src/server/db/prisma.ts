import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/src/generated/prisma/client";
import { withPrismaSchema } from "@/src/server/db/database-url";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function schemaFromUrl(databaseUrl: string): string | undefined {
  try {
    const normalized = databaseUrl
      .replace(/^postgresql:/i, "http:")
      .replace(/^postgres:/i, "http:");
    return new URL(normalized).searchParams.get("schema")?.trim() || undefined;
  } catch {
    return undefined;
  }
}

function createClient(): PrismaClient {
  const raw = process.env.DATABASE_URL;
  const schemaOverride = process.env.PRISMA_SCHEMA_NAME?.trim();
  const url = raw ? withPrismaSchema(raw, schemaOverride) : undefined;
  const connectionString = url ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to create PrismaClient");
  }
  const schema = schemaOverride || schemaFromUrl(connectionString) || "public";
  // Prisma 7 adapter does not honor ?schema= the way prisma-client-js did;
  // pass schema explicitly and pin search_path for raw queries / migrate helpers.
  const adapter = new PrismaPg(
    {
      connectionString,
      options: `-c search_path="${schema.replace(/"/g, '""')}",public`,
    },
    { schema },
  );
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
