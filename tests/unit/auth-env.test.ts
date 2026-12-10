import { describe, expect, it } from "vitest";
import {
  isInsecureIssuer,
  isInsecureSecret,
  resolveAuthEnv,
} from "@/src/server/auth/env";

const secureEnv = {
  NODE_ENV: "production",
  AUTH_URL: "https://tracker.example.com",
  AUTH_SECRET: "a-real-long-random-secret-value",
  AUTH_OIDC_ISSUER: "https://idp.example.com/realms/tracker",
  AUTH_OIDC_CLIENT_ID: "tracker",
  AUTH_OIDC_CLIENT_SECRET: "a-real-oidc-client-secret",
} as NodeJS.ProcessEnv;

describe("resolveAuthEnv", () => {
  it("rejects missing AUTH_SECRET in production", () => {
    expect(() =>
      resolveAuthEnv({
        ...secureEnv,
        AUTH_SECRET: undefined,
      }),
    ).toThrow(/AUTH_SECRET/);
  });

  it("rejects known placeholder AUTH_SECRET in production", () => {
    expect(() =>
      resolveAuthEnv({
        ...secureEnv,
        AUTH_SECRET: "dev-only-change-me",
      }),
    ).toThrow(/AUTH_SECRET/);
  });

  it("rejects placeholder OIDC issuer and client secret in production", () => {
    expect(() =>
      resolveAuthEnv({
        ...secureEnv,
        AUTH_OIDC_ISSUER: "https://example.invalid/oidc",
        AUTH_OIDC_CLIENT_SECRET: "replace-me",
      }),
    ).toThrow(/AUTH_OIDC_ISSUER/);
  });

  it("rejects missing AUTH_OIDC_CLIENT_ID in production", () => {
    expect(() =>
      resolveAuthEnv({
        ...secureEnv,
        AUTH_OIDC_CLIENT_ID: "",
      }),
    ).toThrow(/AUTH_OIDC_CLIENT_ID/);
  });

  it("accepts real values in production", () => {
    const env = resolveAuthEnv(secureEnv);
    expect(env.secret).toBe(secureEnv.AUTH_SECRET);
    expect(env.oidcIssuer).toBe(secureEnv.AUTH_OIDC_ISSUER);
    expect(env.oidcClientId).toBe(secureEnv.AUTH_OIDC_CLIENT_ID);
    expect(env.oidcClientSecret).toBe(secureEnv.AUTH_OIDC_CLIENT_SECRET);
  });

  it("allows missing values outside production for local/test boot", () => {
    const env = resolveAuthEnv({ NODE_ENV: "test" });
    expect(env.secret).toBe("dev-only-change-me");
    expect(env.oidcIssuer).toBe("https://example.invalid/oidc");
    expect(env.oidcClientId).toBe("tracker");
    expect(env.oidcClientSecret).toBe("replace-me");
  });

  it("allows missing values during next build (phase-production-build)", () => {
    const env = resolveAuthEnv({
      NODE_ENV: "production",
      NEXT_PHASE: "phase-production-build",
    });
    expect(env.secret).toBe("dev-only-change-me");
    expect(env.oidcIssuer).toBe("https://example.invalid/oidc");
    expect(env.oidcClientId).toBe("tracker");
    expect(env.oidcClientSecret).toBe("replace-me");
  });

  it("still rejects missing AUTH_SECRET at production runtime without NEXT_PHASE", () => {
    expect(() =>
      resolveAuthEnv({
        NODE_ENV: "production",
        AUTH_SECRET: undefined,
        AUTH_OIDC_ISSUER: secureEnv.AUTH_OIDC_ISSUER,
        AUTH_OIDC_CLIENT_ID: secureEnv.AUTH_OIDC_CLIENT_ID,
        AUTH_OIDC_CLIENT_SECRET: secureEnv.AUTH_OIDC_CLIENT_SECRET,
      }),
    ).toThrow(/AUTH_SECRET/);
  });
});

describe("placeholder detection", () => {
  it("flags insecure secrets and issuers", () => {
    expect(isInsecureSecret(undefined)).toBe(true);
    expect(isInsecureSecret("generate-a-long-random-secret")).toBe(true);
    expect(isInsecureSecret("a-real-long-random-secret-value")).toBe(false);
    expect(isInsecureIssuer(undefined)).toBe(true);
    expect(isInsecureIssuer("https://example.invalid/oidc")).toBe(true);
    expect(isInsecureIssuer("https://idp.example.com")).toBe(false);
  });
});
