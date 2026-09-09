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

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
