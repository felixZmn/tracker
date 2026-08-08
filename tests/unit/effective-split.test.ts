import { describe, expect, it } from "vitest";
import { allocateByShareBps } from "@/src/server/domain/split";

describe("effective split resolution", () => {
  it("uses override shares when provided", () => {
    const amount = 100n;
    const override = [
      { userId: "a", shareBps: 7000 },
      { userId: "b", shareBps: 3000 },
    ];
    const allocated = allocateByShareBps(amount, override);
    expect(allocated.find((a) => a.userId === "a")?.amountMinor).toBe(70n);
    expect(allocated.find((a) => a.userId === "b")?.amountMinor).toBe(30n);
  });

  it("default equal split differs from override", () => {
    const amount = 100n;
    const def = [
      { userId: "a", shareBps: 5000 },
      { userId: "b", shareBps: 5000 },
    ];
    const override = [
      { userId: "a", shareBps: 10000 },
      { userId: "b", shareBps: 0 },
    ];
    const d = allocateByShareBps(amount, def);
    const o = allocateByShareBps(amount, override);
    expect(d.find((x) => x.userId === "a")?.amountMinor).toBe(50n);
    expect(o.find((x) => x.userId === "a")?.amountMinor).toBe(100n);
  });
});
