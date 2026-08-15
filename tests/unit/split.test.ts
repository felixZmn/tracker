import { describe, expect, it } from "vitest";
import {
  SHARE_BPS_TOTAL,
  allocateByShareBps,
  assertSharesSumToTotal,
  scaleRemainingShares,
} from "@/src/server/domain/split";

describe("split allocation", () => {
  it("requires shareBps to sum to 10000", () => {
    expect(() =>
      assertSharesSumToTotal([
        { userId: "a", shareBps: 5000 },
        { userId: "b", shareBps: 4999 },
      ]),
    ).toThrow(/10000/);
  });

  it("allocates exact halves with no remainder", () => {
    const result = allocateByShareBps(100n, [
      { userId: "u2", shareBps: 5000 },
      { userId: "u1", shareBps: 5000 },
    ]);
    expect(result).toEqual([
      { userId: "u1", amountMinor: 50n },
      { userId: "u2", amountMinor: 50n },
    ]);
  });

  it("assigns remainder to members by ascending userId", () => {
    // 100 * 3333/10000 = 33 trunc; 100 * 3334/10000 = 33 trunc; 100 * 3333/10000 = 33 trunc
    // sum = 99; remainder 1 → first by ascending userId (alice)
    const result = allocateByShareBps(100n, [
      { userId: "carol", shareBps: 3333 },
      { userId: "alice", shareBps: 3333 },
      { userId: "bob", shareBps: 3334 },
    ]);

    expect(result.map((r) => r.userId)).toEqual(["alice", "bob", "carol"]);
    const sum = result.reduce((acc, r) => acc + r.amountMinor, 0n);
    expect(sum).toBe(100n);
    expect(result.find((r) => r.userId === "alice")!.amountMinor).toBe(34n);
    expect(result.find((r) => r.userId === "bob")!.amountMinor).toBe(33n);
    expect(result.find((r) => r.userId === "carol")!.amountMinor).toBe(33n);
  });

  it("distributes multi-unit remainder in ascending userId order", () => {
    // 10 * 5000/10000 = 5 each for two; no remainder
    // 10 with 1/3-ish: use 3333+3333+3334 on amount 10
    // trunc: 3, 3, 3 = 9; rem 1 → first ascending id
    const result = allocateByShareBps(10n, [
      { userId: "z", shareBps: 3333 },
      { userId: "a", shareBps: 3333 },
      { userId: "m", shareBps: 3334 },
    ]);
    expect(result.reduce((acc, r) => acc + r.amountMinor, 0n)).toBe(10n);
    expect(result[0]).toEqual({ userId: "a", amountMinor: 4n });
    expect(result[1]).toEqual({ userId: "m", amountMinor: 3n });
    expect(result[2]).toEqual({ userId: "z", amountMinor: 3n });
  });

  it("handles 100% single member", () => {
    const result = allocateByShareBps(999n, [{ userId: "solo", shareBps: SHARE_BPS_TOTAL }]);
    expect(result).toEqual([{ userId: "solo", amountMinor: 999n }]);
  });

  it("handles uneven 70/30 split with remainder", () => {
    // 100 * 7000/10000 = 70; 100 * 3000/10000 = 30 — exact
    expect(
      allocateByShareBps(100n, [
        { userId: "b", shareBps: 3000 },
        { userId: "a", shareBps: 7000 },
      ]),
    ).toEqual([
      { userId: "a", amountMinor: 70n },
      { userId: "b", amountMinor: 30n },
    ]);

    // 101 * 7000/10000 = 70; 101 * 3000/10000 = 30; sum 100; rem 1 → a (ascending)
    const withRem = allocateByShareBps(101n, [
      { userId: "b", shareBps: 3000 },
      { userId: "a", shareBps: 7000 },
    ]);
    expect(withRem.reduce((acc, r) => acc + r.amountMinor, 0n)).toBe(101n);
    expect(withRem).toEqual([
      { userId: "a", amountMinor: 71n },
      { userId: "b", amountMinor: 30n },
    ]);
  });
});

describe("scaleRemainingShares", () => {
  it("scales 5000/3000 after removing 2000 to exactly 10000", () => {
    const result = scaleRemainingShares([
      { userId: "b", shareBps: 3000 },
      { userId: "a", shareBps: 5000 },
    ]);
    expect(result.reduce((acc, s) => acc + s.shareBps, 0)).toBe(SHARE_BPS_TOTAL);
    expect(result).toEqual([
      { userId: "a", shareBps: 6250 },
      { userId: "b", shareBps: 3750 },
    ]);
  });

  it("assigns leftover bps by ascending userId", () => {
    // R=3; floor(2*10000/3)=6666, floor(1*10000/3)=3333; leftover 1 → userId "a"
    const result = scaleRemainingShares([
      { userId: "z", shareBps: 1 },
      { userId: "a", shareBps: 2 },
    ]);
    expect(result.reduce((acc, s) => acc + s.shareBps, 0)).toBe(SHARE_BPS_TOTAL);
    expect(result).toEqual([
      { userId: "a", shareBps: 6667 },
      { userId: "z", shareBps: 3333 },
    ]);
  });

  it("uses equal shares when remaining prior shares total 0 (R=0)", () => {
    const result = scaleRemainingShares([
      { userId: "b", shareBps: 0 },
      { userId: "a", shareBps: 0 },
    ]);
    expect(result).toEqual([
      { userId: "a", shareBps: 5000 },
      { userId: "b", shareBps: 5000 },
    ]);
  });
});
