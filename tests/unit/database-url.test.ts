import { describe, expect, it } from "vitest";
import {
  databaseRole,
  withPrismaSchema,
} from "@/src/server/db/database-url";
import { poolConfigFromDatabaseUrl } from "@/src/server/db/prisma";

describe("databaseRole", () => {
  it("reads the role from a postgres URI", () => {
    expect(databaseRole("postgresql://tracker:pass@host:5432/tracker")).toBe(
      "tracker",
    );
  });

  it("decodes percent-encoded userinfo", () => {
    expect(
      databaseRole("postgresql://app%2Duser:p%40ss@host:5432/db"),
    ).toBe("app-user");
  });
});

describe("withPrismaSchema", () => {
  it("appends schema=<role> when missing", () => {
    expect(withPrismaSchema("postgresql://tracker:p@h:5432/db")).toBe(
      "postgresql://tracker:p@h:5432/db?schema=tracker",
    );
  });

  it("honors an explicit schema override", () => {
    expect(withPrismaSchema("postgresql://tracker:p@h:5432/db", "custom")).toBe(
      "postgresql://tracker:p@h:5432/db?schema=custom",
    );
  });

  it("leaves an existing schema= param alone", () => {
    const url = "postgresql://tracker:p@h:5432/db?schema=public";
    expect(withPrismaSchema(url)).toBe(url);
  });
});

describe("poolConfigFromDatabaseUrl", () => {
  it("strips schema= for node-pg and returns it separately", () => {
    const { pool, schema } = poolConfigFromDatabaseUrl(
      "postgresql://tracker:p@localhost:5432/db?schema=public",
    );
    expect(schema).toBe("public");
    expect(pool.connectionString).toBe(
      "postgresql://tracker:p@localhost:5432/db",
    );
    expect(pool.ssl).toBeUndefined();
  });

  it("honors schema override over URL schema", () => {
    const { pool, schema } = poolConfigFromDatabaseUrl(
      "postgresql://tracker:p@localhost:5432/db?schema=public",
      "tracker",
    );
    expect(schema).toBe("tracker");
    expect(pool.connectionString).toBe(
      "postgresql://tracker:p@localhost:5432/db",
    );
  });

  it("maps sslmode=require to rejectUnauthorized false (Prisma 6 compat)", () => {
    const { pool } = poolConfigFromDatabaseUrl(
      "postgresql://tracker:p@db.example:5432/db?schema=public&sslmode=require",
    );
    expect(pool.connectionString).toBe(
      "postgresql://tracker:p@db.example:5432/db",
    );
    expect(pool.ssl).toEqual({ rejectUnauthorized: false });
  });

  it("leaves remote URLs cleartext unless sslmode is set (Bitnami in-cluster)", () => {
    const { pool } = poolConfigFromDatabaseUrl(
      "postgresql://tracker:p@tracker-postgresql:5432/db?schema=public",
    );
    expect(pool.ssl).toBeUndefined();
  });
});
