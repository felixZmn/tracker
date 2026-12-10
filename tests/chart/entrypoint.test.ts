import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const entrypoint = readFileSync(
  resolve(__dirname, "../../scripts/docker-entrypoint.sh"),
  "utf8",
);

describe("container entrypoint", () => {
  it("pins Prisma to the DB role schema (CNPG), migrates, then starts", () => {
    expect(entrypoint).toMatch(/PRISMA_SCHEMA_NAME/);
    expect(entrypoint).toMatch(/database_role/);
    expect(entrypoint).toMatch(/append_query_param schema/);
    expect(entrypoint).toMatch(/CREATE SCHEMA IF NOT EXISTS/);
    expect(entrypoint).toMatch(
      /node \.\/node_modules\/prisma\/build\/index\.js db execute --stdin/,
    );
    expect(entrypoint).not.toMatch(/db execute --stdin --url/);
    expect(entrypoint).toMatch(
      /node \.\/node_modules\/prisma\/build\/index\.js migrate deploy/,
    );
    expect(entrypoint).toMatch(/exec node server\.js/);
    expect(entrypoint).not.toMatch(/append_query_param schema public/);
    expect(entrypoint).not.toMatch(/migrations-applied/);
  });

  it("fails closed in production when auth secrets are missing", () => {
    expect(entrypoint).toMatch(/AUTH_SECRET is missing/);
    expect(entrypoint).toMatch(
      /AUTH_OIDC_ISSUER, AUTH_OIDC_CLIENT_ID, and AUTH_OIDC_CLIENT_SECRET/,
    );
    expect(entrypoint).toMatch(/AUTH_URL is unset/);
  });

  it("rejects hostile Prisma schema identifiers", () => {
    expect(entrypoint).toMatch(/must match \[A-Za-z0-9_\]\+/);
    expect(entrypoint).toMatch(/\*\[!a-zA-Z0-9_\]\*/);
  });

  it("pins sslmode=require for non-local hosts (CNPG hostssl)", () => {
    expect(entrypoint).toMatch(/append_query_param sslmode/);
    expect(entrypoint).toMatch(/DATABASE_SSLMODE/);
    expect(entrypoint).toMatch(/sslmode require/);
  });
});
