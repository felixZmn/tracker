import { describe, expect, it } from "vitest";
import { assertSharesSumToTotal, SHARE_BPS_TOTAL } from "@/src/server/domain/split";
import { equalShares } from "@/src/server/services/invite-service";

describe("split history / shareBps", () => {
  it("requires shares to sum to 10000", () => {
    expect(() =>
      assertSharesSumToTotal([
        { userId: "a", shareBps: 5000 },
        { userId: "b", shareBps: 5000 },
      ]),
    ).not.toThrow();
    expect(() =>
      assertSharesSumToTotal([{ userId: "a", shareBps: 9999 }]),
    ).toThrow(/10000/);
  });

  it("equalShares always totals 10000", () => {
    for (const n of [1, 2, 3, 7]) {
      const ids = Array.from({ length: n }, (_, i) => `u${i}`);
      const shares = equalShares(ids);
      const sum = shares.reduce((a, s) => a + s.shareBps, 0);
      expect(sum).toBe(SHARE_BPS_TOTAL);
    }
  });
});
