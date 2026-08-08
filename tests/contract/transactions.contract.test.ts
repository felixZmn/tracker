import { describe, expect, it } from "vitest";
import { z } from "zod";
import { MoneyMinorSchema, CurrencyCodeSchema } from "@/src/lib/schemas";

/** Contract: POST /transactions request/response money fields are integer strings. */
const TransactionCreateContract = z.object({
  type: z.enum(["income", "expense"]),
  title: z.string().min(1),
  amountMinor: z.string().regex(/^-?[0-9]+$/),
  accountId: z.string().min(1),
  categoryId: z.string().min(1),
  effectiveAt: z.string().min(1),
});

const TransactionResponseContract = z.object({
  id: z.string(),
  type: z.enum(["income", "expense", "settlement"]),
  title: z.string(),
  amountMinor: z.string().regex(/^-?[0-9]+$/),
  currency: CurrencyCodeSchema,
  accountId: z.string(),
  categoryId: z.string(),
  effectiveAt: z.string(),
});

describe("POST /transactions contract", () => {
  it("accepts OpenAPI-shaped create body with string minor units", () => {
    const body = {
      type: "expense",
      title: "Coffee",
      amountMinor: "350",
      accountId: "acc_1",
      categoryId: "cat_1",
      effectiveAt: "2026-08-08T10:00:00.000Z",
    };
    expect(TransactionCreateContract.parse(body).amountMinor).toBe("350");
    expect(MoneyMinorSchema.parse(body.amountMinor)).toBe(350n);
  });

  it("rejects float amountMinor in contract", () => {
    expect(() =>
      TransactionCreateContract.parse({
        type: "expense",
        title: "Bad",
        amountMinor: "3.50",
        accountId: "a",
        categoryId: "c",
        effectiveAt: "2026-08-08T10:00:00.000Z",
      }),
    ).toThrow();
  });

  it("serializes response amountMinor as string", () => {
    const response = {
      id: "tx_1",
      type: "expense",
      title: "Coffee",
      amountMinor: "350",
      currency: "EUR",
      accountId: "acc_1",
      categoryId: "cat_1",
      effectiveAt: "2026-08-08T10:00:00.000Z",
    };
    expect(TransactionResponseContract.parse(response).amountMinor).toBe("350");
  });
});
