import { PrismaClient } from "@prisma/client";
import { withPrismaSchema } from "@/src/server/db/database-url";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createClient(): PrismaClient {
  const raw = process.env.DATABASE_URL;
  const schemaOverride = process.env.PRISMA_SCHEMA_NAME?.trim();
  const url = raw ? withPrismaSchema(raw, schemaOverride) : undefined;
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    ...(url ? { datasources: { db: { url } } } : {}),
  });
}

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
