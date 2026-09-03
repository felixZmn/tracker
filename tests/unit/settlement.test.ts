import { describe, expect, it } from "vitest";
import {
  computeMemberNets,
  computeSettlementObligations,
  netsToPairwiseObligations,
} from "@/src/server/domain/settlement";

describe("settlement", () => {
  it("computes nets that sum to zero for a simple equal split", () => {
    // Alice pays 100; 50/50 with Bob → Alice net +50, Bob net -50
    const nets = computeMemberNets([
      {
        type: "expense",
        payerUserId: "alice",
        amountMinor: 100n,
        shares: [
          { userId: "alice", shareBps: 5000 },
          { userId: "bob", shareBps: 5000 },
        ],
      },
    ]);

    expect(nets.reduce((acc, n) => acc + n.netMinor, 0n)).toBe(0n);
    expect(nets.find((n) => n.userId === "alice")!.netMinor).toBe(50n);
    expect(nets.find((n) => n.userId === "bob")!.netMinor).toBe(-50n);
  });

  it("produces pairwise Bob→Alice for the equal-split case", () => {
    const obligations = computeSettlementObligations([
      {
        type: "expense",
        payerUserId: "alice",
        amountMinor: 100n,
        shares: [
          { userId: "alice", shareBps: 5000 },
          { userId: "bob", shareBps: 5000 },
        ],
      },
    ]);

    expect(obligations).toEqual([
      { fromUserId: "bob", toUserId: "alice", amountMinor: 50n },
    ]);
  });

  it("nets multiple transactions before pairwise", () => {
    // Alice pays 100 (50/50); Bob pays 40 (50/50)
    // Alice: paid 100 owed 70 → net +30
    // Bob: paid 40 owed 70 → net -30
    const obligations = computeSettlementObligations([
      {
        type: "expense",
        payerUserId: "alice",
        amountMinor: 100n,
        shares: [
          { userId: "alice", shareBps: 5000 },
          { userId: "bob", shareBps: 5000 },
        ],
      },
      {
        type: "expense",
        payerUserId: "bob",
        amountMinor: 40n,
        shares: [
          { userId: "alice", shareBps: 5000 },
          { userId: "bob", shareBps: 5000 },
        ],
      },
    ]);

    expect(obligations).toEqual([
      { fromUserId: "bob", toUserId: "alice", amountMinor: 30n },
    ]);
  });

  it("handles three-party greedy settle", () => {
    // Carol pays 90; equal thirds → each owes 30
    // Alice net -30, Bob net -30, Carol net +60
    const nets = computeMemberNets([
      {
        type: "expense",
        payerUserId: "carol",
        amountMinor: 90n,
        shares: [
          { userId: "alice", shareBps: 3334 },
          { userId: "bob", shareBps: 3333 },
          { userId: "carol", shareBps: 3333 },
        ],
      },
    ]);

    expect(nets.reduce((acc, n) => acc + n.netMinor, 0n)).toBe(0n);

    const obligations = netsToPairwiseObligations(nets);
    const transferSum = obligations.reduce((acc, o) => acc + o.amountMinor, 0n);
    expect(transferSum).toBe(nets.find((n) => n.userId === "carol")!.netMinor);

    // Reconstruct nets from obligations and verify
    const reconstructed = new Map<string, bigint>();
    for (const n of nets) {
      reconstructed.set(n.userId, 0n);
    }
    for (const o of obligations) {
      reconstructed.set(o.fromUserId, (reconstructed.get(o.fromUserId) ?? 0n) - o.amountMinor);
      reconstructed.set(o.toUserId, (reconstructed.get(o.toUserId) ?? 0n) + o.amountMinor);
    }
    for (const n of nets) {
      expect(reconstructed.get(n.userId)).toBe(n.netMinor);
    }
  });

  it("returns empty obligations when already settled", () => {
    expect(netsToPairwiseObligations([{ userId: "a", netMinor: 0n }])).toEqual([]);
  });

  it("nets shared income as the inverse of a household expense", () => {
    // Alice pays 100 and receives a shared 40 refund; Bob owes Alice 30.
    const obligations = computeSettlementObligations([
      {
        type: "expense",
        payerUserId: "alice",
        amountMinor: 100n,
        shares: [
          { userId: "alice", shareBps: 5000 },
          { userId: "bob", shareBps: 5000 },
        ],
      },
      {
        type: "income",
        payerUserId: "alice",
        amountMinor: 40n,
        shares: [
          { userId: "alice", shareBps: 5000 },
          { userId: "bob", shareBps: 5000 },
        ],
      },
    ]);

    expect(obligations).toEqual([
      { fromUserId: "bob", toUserId: "alice", amountMinor: 30n },
    ]);
  });
});
