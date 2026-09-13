import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const values = readFileSync(resolve(root, "charts/tracker/values.yaml"), "utf8");
const ci = readFileSync(resolve(root, ".github/workflows/ci.yml"), "utf8");

describe("chart values do not ship secrets", () => {
  it("keeps database, OIDC, and pull-secret defaults empty or placeholder", () => {
    expect(values).toMatch(/existingSecret:\s*""/);
    expect(values).toMatch(/dockerconfigjson:\s*""/);
    expect(values).not.toMatch(/^\s+password:\s+\S+/m);
    expect(values).not.toMatch(/clientSecret:/);
    expect(values).not.toMatch(/AUTH_SECRET/);
    expect(values).not.toMatch(/AUTH_OIDC_CLIENT_SECRET/);
    expect(values).not.toMatch(/-----BEGIN/);
    expect(values).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}/);
  });

  it("chart job sed only rewrites image registry, repository, and tag", () => {
    expect(ci).toMatch(/sed -i "s\|\^  registry:/);
    expect(ci).toMatch(/sed -i "s\|\^  repository:/);
    expect(ci).toMatch(/sed -i "s\|\^  tag:/);
    expect(ci).not.toMatch(/sed[\s\S]{0,80}password/);
    expect(ci).not.toMatch(/sed[\s\S]{0,80}dockerconfigjson/);
    expect(ci).not.toMatch(/sed[\s\S]{0,80}clientSecret/);
  });
});
