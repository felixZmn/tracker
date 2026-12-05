import { describe, expect, it } from "vitest";
import { serializeTransaction } from "@/src/server/api/serialize";
import type { Transaction } from "@/src/generated/prisma/client";

function baseTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: "t1",
    userId: "owner",
    createdByUserId: "owner",
    updatedByUserId: "owner",
    createdViaProxy: false,
    accountId: "a1",
    categoryId: "c1",
    type: "expense",
    title: "Test",
    description: null,
    amountMinor: 100n,
    currency: "EUR",
    effectiveAt: new Date("2026-08-01T00:00:00.000Z"),
    householdId: null,
    splitOverride: null,
    settlementId: null,
    settlementTransferId: null,
    transferToAccountId: null,
    voidedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("serialize attribution", () => {
  it("marks proxy fields when createdViaProxy", () => {
    const json = serializeTransaction(
      baseTx({
        createdByUserId: "actor",
        updatedByUserId: "actor",
        createdViaProxy: true,
        householdId: "hh",
      }),
      {
        owner: { id: "owner", displayName: "Owner", email: "o@example.com" },
        recordedBy: { id: "actor", displayName: "Actor", email: "a@example.com" },
      },
    );
    expect(json.createdViaProxy).toBe(true);
    expect(json.userId).toBe("owner");
    expect(json.createdByUserId).toBe("actor");
    expect(json.owner?.id).toBe("owner");
    expect(json.recordedBy?.id).toBe("actor");
  });

  it("omits false proxy implication for self-entered", () => {
    const json = serializeTransaction(baseTx());
    expect(json.createdViaProxy).toBe(false);
    expect(json.owner).toBeUndefined();
  });

  it("sets fromRecurring from the occurrence link", () => {
    const linked = serializeTransaction({
      ...baseTx(),
      recurringOccurrence: { id: "occ" },
    });
    expect(linked.fromRecurring).toBe(true);
    expect(JSON.stringify(linked)).not.toContain("definitionId");
    expect(JSON.stringify(linked)).not.toContain("occ");

    expect(serializeTransaction(baseTx()).fromRecurring).toBe(false);
    expect(
      serializeTransaction({ ...baseTx(), recurringOccurrence: null }).fromRecurring,
    ).toBe(false);
  });
});
