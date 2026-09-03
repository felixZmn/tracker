import { describe, expect, it } from "vitest";
import { computeSettlementObligations } from "@/src/server/domain/settlement";

describe("settle month fixtures", () => {
  it("nets to zero with pairwise obligations", () => {
    const obligations = computeSettlementObligations([
      {
        type: "expense",
        payerUserId: "alice",
        amountMinor: 10000n,
        shares: [
          { userId: "alice", shareBps: 5000 },
          { userId: "bob", shareBps: 5000 },
        ],
      },
    ]);
    // alice paid 10000, owed 5000 => +5000 creditor; bob owed 5000 => debtor
    expect(obligations).toEqual([
      { fromUserId: "bob", toUserId: "alice", amountMinor: 5000n },
    ]);
    const sum = obligations.reduce((a, o) => a + o.amountMinor, 0n);
    expect(sum).toBe(5000n);
  });
});
