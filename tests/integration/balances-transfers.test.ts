import { afterEach, describe, expect, it } from "vitest";
import { createTestUser, cleanupUser } from "./helpers";
import {
  createAccount,
  patchAccount,
} from "@/src/server/services/account-service";
import { createTransaction } from "@/src/server/services/transaction-service";
import { createCategory } from "@/src/server/services/category-service";
import { getBalancesOverview } from "@/src/server/services/balance-service";
import {
  createTransfer,
  voidTransfer,
} from "@/src/server/services/transfer-service";

const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

describe("balances and transfers", () => {
  it("computes FR-021 balances and transfer net-zero + void restore", async () => {
    const u = await createTestUser("bal");
    userIds.push(u.user.id);

    const a = await createAccount(u.user.id, {
      name: "Checking",
      openingBalanceMinor: "10000",
    });
    const b = await createAccount(u.user.id, {
      name: "Savings",
      openingBalanceMinor: "0",
    });
    const incomeCat = await createCategory(u.user.id, {
      name: "Pay",
      kind: "income",
    });
    const expenseCat = await createCategory(u.user.id, {
      name: "Food",
      kind: "expense",
    });

    await createTransaction(u.user.id, {
      type: "income",
      title: "Wage",
      amountMinor: "2000",
      accountId: a.id,
      categoryId: incomeCat.id,
      effectiveAt: new Date().toISOString(),
    });
    await createTransaction(u.user.id, {
      type: "expense",
      title: "Lunch",
      amountMinor: "500",
      accountId: a.id,
      categoryId: expenseCat.id,
      effectiveAt: new Date().toISOString(),
    });

    let balances = await getBalancesOverview(u.user.id);
    expect(balances.totalBalanceMinor).toBe(11500n);
    expect(
      balances.accounts.find((x) => x.accountId === a.id)?.currentBalanceMinor,
    ).toBe(11500n);

    const transfer = await createTransfer(u.user.id, {
      fromAccountId: a.id,
      toAccountId: b.id,
      amountMinor: "3000",
      title: "Move",
      effectiveAt: new Date().toISOString(),
    });

    balances = await getBalancesOverview(u.user.id);
    expect(balances.totalBalanceMinor).toBe(11500n);
    expect(
      balances.accounts.find((x) => x.accountId === a.id)?.currentBalanceMinor,
    ).toBe(8500n);
    expect(
      balances.accounts.find((x) => x.accountId === b.id)?.currentBalanceMinor,
    ).toBe(3000n);

    await voidTransfer(u.user.id, transfer.id);
    balances = await getBalancesOverview(u.user.id);
    expect(
      balances.accounts.find((x) => x.accountId === a.id)?.currentBalanceMinor,
    ).toBe(11500n);
    expect(
      balances.accounts.find((x) => x.accountId === b.id)?.currentBalanceMinor,
    ).toBe(0n);

    await patchAccount(u.user.id, a.id, { openingBalanceMinor: "5000" });
    balances = await getBalancesOverview(u.user.id);
    expect(
      balances.accounts.find((x) => x.accountId === a.id)?.currentBalanceMinor,
    ).toBe(6500n);
  });
});
