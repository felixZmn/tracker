import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function source(relativePath: string): string {
  return readFileSync(resolve(relativePath), "utf8");
}

describe("auth hardening layout", () => {
  it("loads recurring settings via the service, not a Host-header self-fetch", () => {
    const page = source("app/(app)/settings/recurring/page.tsx");
    expect(page).toContain("listRecurringDefinitions");
    expect(page).toContain("serializeRecurring");
    expect(page).not.toContain("x-forwarded-proto");
    expect(page).not.toMatch(/\bfetch\s*\(/);
    expect(page).not.toMatch(/from\s+["']next\/headers["']/);
  });

  it("default-denies unauthenticated /api/v1 in middleware while leaving health/auth unmatched", () => {
    const mw = source("middleware.ts");
    expect(mw).toContain('"/api/v1/:path*"');
    expect(mw).toContain('pathname.startsWith("/api/v1")');
    expect(mw).toContain('code: "unauthorized"');
    expect(mw).toContain("Authentication required");
    expect(mw).not.toContain("/api/health");
    expect(mw).not.toContain("/api/auth");
  });

  it("validates sign-in callbackUrl with safeCallbackUrl", () => {
    const page = source("app/(auth)/sign-in/page.tsx");
    expect(page).toContain("safeCallbackUrl");
    expect(page).toContain('redirectTo: callbackUrl');
    expect(page).toContain('role="alert"');
    expect(page).not.toContain("DATABASE_URL");
    expect(page).not.toContain("schema=public");
    expect(page).not.toContain("AUTH_TRUST_HOST");
    expect(page).not.toContain("pod logs");
  });
});
