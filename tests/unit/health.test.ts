import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/health/route";

describe("GET /api/health", () => {
  it("returns 200 with status ok and no ledger/expense fields", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ status: "ok" });
    expect(body).not.toHaveProperty("transactions");
    expect(body).not.toHaveProperty("accounts");
    expect(body).not.toHaveProperty("expenses");
    expect(body).not.toHaveProperty("amountMinor");
    expect(body).not.toHaveProperty("balance");
    expect(Object.keys(body)).toEqual(["status"]);
  });
});
