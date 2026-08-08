import { describe, expect, it } from "vitest";
import {
  classifyTransactionForAccount,
  computeAccountBalance,
  transactionSignedContributionForAccount,
  type BalanceMovement,
  type TransactionLike,
} from "@/src/server/domain/balance";

describe("computeAccountBalance", () => {
  it("starts from a negative opening balance", () => {
    const movements: BalanceMovement[] = [
      { kind: "income", amountMinor: 5000n },
      { kind: "expense", amountMinor: 2000n },
    ];
    expect(computeAccountBalance(-10000n, movements)).toBe(-7000n);
  });

  it("excludes voided movements", () => {
    const movements: BalanceMovement[] = [
      { kind: "income", amountMinor: 1000n },
      { kind: "expense", amountMinor: 400n, voided: true },
      { kind: "expense", amountMinor: 200n },
    ];
    expect(computeAccountBalance(0n, movements)).toBe(800n);
  });
});

describe("settlement legs", () => {
  const payerTx: TransactionLike = {
    type: "settlement",
    userId: "user-a",
    accountId: "acct-a",
    amountMinor: 3000n,
    settlementTransfer: { fromUserId: "user-a", toUserId: "user-b" },
  };

  const receiverTx: TransactionLike = {
    type: "settlement",
    userId: "user-b",
    accountId: "acct-b",
    amountMinor: 3000n,
    settlementTransfer: { fromUserId: "user-a", toUserId: "user-b" },
  };

  it("treats payer as outflow and receiver as inflow", () => {
    expect(classifyTransactionForAccount(payerTx, "acct-a")).toEqual({
      kind: "settlement_out",
      amountMinor: 3000n,
      voided: false,
    });
    expect(classifyTransactionForAccount(receiverTx, "acct-b")).toEqual({
      kind: "settlement_in",
      amountMinor: 3000n,
      voided: false,
    });
  });

  it("applies settlement movements to balances", () => {
    const payerBalance = computeAccountBalance(10000n, [
      { kind: "settlement_out", amountMinor: 3000n },
    ]);
    const receiverBalance = computeAccountBalance(0n, [
      { kind: "settlement_in", amountMinor: 3000n },
    ]);
    expect(payerBalance).toBe(7000n);
    expect(receiverBalance).toBe(3000n);
  });
});

describe("transfers", () => {
  const transfer: TransactionLike = {
    type: "transfer",
    userId: "user-1",
    accountId: "acct-source",
    transferToAccountId: "acct-dest",
    amountMinor: 2500n,
  };

  it("classifies source as outflow and destination as inflow", () => {
    expect(classifyTransactionForAccount(transfer, "acct-source")).toEqual({
      kind: "transfer_out",
      amountMinor: 2500n,
      voided: false,
    });
    expect(classifyTransactionForAccount(transfer, "acct-dest")).toEqual({
      kind: "transfer_in",
      amountMinor: 2500n,
      voided: false,
    });
  });

  it("is net zero across both accounts", () => {
    const source = computeAccountBalance(10000n, [{ kind: "transfer_out", amountMinor: 2500n }]);
    const dest = computeAccountBalance(500n, [{ kind: "transfer_in", amountMinor: 2500n }]);
    expect(source).toBe(7500n);
    expect(dest).toBe(3000n);
    expect(source + dest).toBe(10500n);

    const beforeTotal = 10000n + 500n;
    const afterTotal = source + dest;
    expect(afterTotal).toBe(beforeTotal);
  });

  it("signed contributions cancel for a transfer pair", () => {
    const out = transactionSignedContributionForAccount(transfer, "acct-source");
    const inn = transactionSignedContributionForAccount(transfer, "acct-dest");
    expect(out + inn).toBe(0n);
  });

  it("ignores voided transfers", () => {
    const voided: TransactionLike = { ...transfer, voidedAt: new Date() };
    expect(transactionSignedContributionForAccount(voided, "acct-source")).toBe(0n);
    expect(transactionSignedContributionForAccount(voided, "acct-dest")).toBe(0n);
  });
});
