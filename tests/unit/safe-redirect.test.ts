import { describe, expect, it } from "vitest";
import { safeCallbackUrl } from "@/src/lib/safe-redirect";

describe("safeCallbackUrl", () => {
  it("defaults to /dashboard when missing or empty", () => {
    expect(safeCallbackUrl(undefined)).toBe("/dashboard");
    expect(safeCallbackUrl(null)).toBe("/dashboard");
    expect(safeCallbackUrl("")).toBe("/dashboard");
    expect(safeCallbackUrl("   ")).toBe("/dashboard");
  });

  it("accepts same-origin relative paths", () => {
    expect(safeCallbackUrl("/dashboard")).toBe("/dashboard");
    expect(safeCallbackUrl("/households/abc/settings")).toBe(
      "/households/abc/settings",
    );
    expect(safeCallbackUrl("/invites/token?x=1")).toBe("/invites/token?x=1");
  });

  it("rejects absolute and protocol-relative URLs", () => {
    expect(safeCallbackUrl("https://evil.example/phish")).toBe("/dashboard");
    expect(safeCallbackUrl("http://evil.example")).toBe("/dashboard");
    expect(safeCallbackUrl("//evil.example/path")).toBe("/dashboard");
    expect(safeCallbackUrl("/\\evil.example")).toBe("/dashboard");
    expect(safeCallbackUrl("dashboard")).toBe("/dashboard");
  });

  it("rejects paths that embed a scheme", () => {
    expect(safeCallbackUrl("/redirect?next=https://evil.example")).toBe(
      "/dashboard",
    );
  });

  it("supports a custom fallback", () => {
    expect(safeCallbackUrl("//evil", "/settings")).toBe("/settings");
  });
});
