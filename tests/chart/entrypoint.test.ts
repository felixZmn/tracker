import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const entrypoint = readFileSync(
  resolve(__dirname, "../../scripts/docker-entrypoint.sh"),
  "utf8",
);

describe("container entrypoint", () => {
  it("pins schema=public, runs migrate deploy, then starts the server", () => {
    expect(entrypoint).toMatch(/append_query_param schema public/);
    expect(entrypoint).toMatch(
      /node \.\/node_modules\/prisma\/build\/index\.js migrate deploy/,
    );
    expect(entrypoint).toMatch(/exec node server\.js/);
    expect(entrypoint).not.toMatch(/migrations-applied/);
    expect(entrypoint).not.toMatch(/already exists/);
  });

  it("fails closed in production when auth secrets are missing", () => {
    expect(entrypoint).toMatch(/AUTH_SECRET is missing/);
    expect(entrypoint).toMatch(
      /AUTH_OIDC_ISSUER, AUTH_OIDC_CLIENT_ID, and AUTH_OIDC_CLIENT_SECRET/,
    );
    expect(entrypoint).toMatch(/AUTH_URL is unset/);
  });
});
