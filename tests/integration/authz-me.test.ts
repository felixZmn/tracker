import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/server/auth/auth", () => ({
  auth: vi.fn(),
}));

import { auth } from "@/src/server/auth/auth";
import { GET } from "@/app/api/v1/me/route";

describe("GET /api/v1/me authz", () => {
  beforeEach(() => {
    vi.mocked(auth).mockReset();
  });

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(auth).mockResolvedValue(null as never);
    const res = await GET();
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("unauthorized");
  });
});
