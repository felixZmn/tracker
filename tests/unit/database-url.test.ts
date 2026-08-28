import { describe, expect, it } from "vitest";
import {
  databaseRole,
  withPrismaSchema,
} from "@/src/server/db/database-url";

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
