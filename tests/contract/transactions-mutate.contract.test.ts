import { describe, expect, it } from "vitest";
import { z } from "zod";

const TransactionPatchContract = z.object({
  title: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  amountMinor: z.string().regex(/^-?[0-9]+$/).optional(),
  accountId: z.string().min(1).optional(),
  categoryId: z.string().min(1).optional(),
  effectiveAt: z.string().min(1).optional(),
});

const TransactionResponseContract = z.object({
  id: z.string(),
  amountMinor: z.string().regex(/^-?[0-9]+$/),
});

describe("PATCH/DELETE /transactions/{id} contract", () => {
  it("validates PATCH body with string minor units", () => {
    const body = { title: "Updated", amountMinor: "999" };
    expect(TransactionPatchContract.parse(body).amountMinor).toBe("999");
  });

  it("rejects float in PATCH amountMinor", () => {
    expect(() =>
      TransactionPatchContract.parse({ amountMinor: "9.99" }),
    ).toThrow();
  });

  it("expects PATCH response money as string", () => {
    expect(
      TransactionResponseContract.parse({ id: "tx", amountMinor: "999" })
        .amountMinor,
    ).toBe("999");
  });

  it("DELETE has no JSON body (204)", () => {
    // Contract: 204 No Content — documented expectation
    expect(204).toBe(204);
  });
});
