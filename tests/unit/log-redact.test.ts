import { describe, expect, it } from "vitest";
import { redactForLog } from "@/src/server/api/log";

describe("redactForLog", () => {
  it("redacts emails, bearer tokens, and connection strings", () => {
    const out = redactForLog({
      email: "user@example.com",
      note: "contact me@x.co and Bearer abc.def",
      DATABASE_URL: "postgresql://u:p@host/db",
      nested: { auth_secret: "sekrit", ok: 1 },
    }) as Record<string, unknown>;

    expect(out.email).toBe("[redacted]");
    expect(String(out.note)).toContain("[email]");
    expect(String(out.note)).toContain("Bearer [redacted]");
    expect(out.DATABASE_URL).toBe("[redacted]");
    expect((out.nested as Record<string, unknown>).auth_secret).toBe(
      "[redacted]",
    );
    expect((out.nested as Record<string, unknown>).ok).toBe(1);
  });
});
