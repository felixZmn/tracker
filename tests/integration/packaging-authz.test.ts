import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/server/auth/auth", () => ({
  auth: vi.fn(),
}));

import { auth } from "@/src/server/auth/auth";
import { GET as getMe } from "@/app/api/v1/me/route";
import { GET as getAccounts } from "@/app/api/v1/accounts/route";

describe("packaging authz — expense APIs stay gated", () => {
  beforeEach(() => {
    vi.mocked(auth).mockReset();
    vi.mocked(auth).mockResolvedValue(null as never);
  });

  it("GET /api/v1/me returns 401 when unauthenticated", async () => {
    const res = await getMe();
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("unauthorized");
  });

  it("GET /api/v1/accounts returns 401 when unauthenticated", async () => {
    const res = await getAccounts();
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("unauthorized");
  });
});
