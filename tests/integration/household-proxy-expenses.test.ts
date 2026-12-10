import { afterEach, describe, expect, it } from "vitest";
import { createTestUser, cleanupUser } from "./helpers";
import { createHousehold } from "@/src/server/services/household-service";
import { createInvite, acceptInvite, equalShares } from "@/src/server/services/invite-service";
import {
  createTransaction,
  updateTransaction,
  deleteTransaction,
  getTransactionForActor,
  listTransactions,
} from "@/src/server/services/transaction-service";
import { getSettlement, settleHouseholdMonth } from "@/src/server/services/settlement-service";
import { getBalancesOverview } from "@/src/server/services/balance-service";
import { prisma } from "@/src/server/db/prisma";

const hasDb = Boolean(process.env.DATABASE_URL);
const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

describe.skipIf(!hasDb)("household proxy expenses", () => {
  async function twoMemberHousehold() {
    const a = await createTestUser("pa");
    const b = await createTestUser("pb");
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, { name: "Flat", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));
    return { a, b, hh };
  }

  it("proxy create lands on owner ledger with exact balance delta", async () => {
    const { a, b, hh } = await twoMemberHousehold();
    const beforeOverview = await getBalancesOverview(b.user.id);
    const before =
      beforeOverview.accounts.find((x) => x.accountId === b.account.id)?.currentBalanceMinor ?? 0n;

    const tx = await createTransaction(a.user.id, {
      type: "expense",
      title: "Groceries for B",
      amountMinor: "1250",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      effectiveAt: new Date().toISOString(),
      householdId: hh.id,
      ownerUserId: b.user.id,
    });

    expect(tx.userId).toBe(b.user.id);
    expect(tx.createdByUserId).toBe(a.user.id);
    expect(tx.createdViaProxy).toBe(true);

    const afterOverview = await getBalancesOverview(b.user.id);
    const after =
      afterOverview.accounts.find((x) => x.accountId === b.account.id)?.currentBalanceMinor ?? 0n;
    expect(after).toBe(before - 1250n);

    const aList = await listTransactions(a.user.id);
    expect(aList.some((t) => t.id === tx.id)).toBe(false);
    const bList = await listTransactions(b.user.id);
    expect(bList.some((t) => t.id === tx.id)).toBe(true);
  });

  it("denies invalid and unauthorized proxy create attempts", async () => {
    const { a, b, hh } = await twoMemberHousehold();
    const outsider = await createTestUser("proxy-outsider");
    userIds.push(outsider.user.id);

    await expect(
      createTransaction(a.user.id, {
        type: "expense",
        title: "No hh",
        amountMinor: "100",
        accountId: b.account.id,
        categoryId: b.expenseCat.id,
        effectiveAt: new Date().toISOString(),
        ownerUserId: b.user.id,
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    await expect(
      createTransaction(a.user.id, {
        type: "income",
        title: "Income for B",
        amountMinor: "100",
        accountId: b.account.id,
        categoryId: b.incomeCat.id,
        effectiveAt: new Date().toISOString(),
        householdId: hh.id,
        ownerUserId: b.user.id,
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    await expect(
      createTransaction(a.user.id, {
        type: "expense",
        title: "Wrong account",
        amountMinor: "100",
        accountId: a.account.id,
        categoryId: b.expenseCat.id,
        effectiveAt: new Date().toISOString(),
        householdId: hh.id,
        ownerUserId: b.user.id,
      }),
    ).rejects.toMatchObject({ code: "not_found" });

    await expect(
      createTransaction(outsider.user.id, {
        type: "expense",
        title: "Not a member",
        amountMinor: "100",
        accountId: b.account.id,
        categoryId: b.expenseCat.id,
        effectiveAt: new Date().toISOString(),
        householdId: hh.id,
        ownerUserId: b.user.id,
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("allows shared-list mutate but protects private personal expenses", async () => {
    const { a, b, hh } = await twoMemberHousehold();
    const outsider = await createTestUser("mutate-outsider");
    userIds.push(outsider.user.id);
    const now = new Date();
    const yearMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const householdTx = await createTransaction(b.user.id, {
      type: "expense",
      title: "Shared bill",
      amountMinor: "500",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      effectiveAt: now.toISOString(),
      householdId: hh.id,
    });
    const personal = await createTransaction(b.user.id, {
      type: "expense",
      title: "Private coffee",
      amountMinor: "300",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      effectiveAt: new Date().toISOString(),
    });

    expect((await getTransactionForActor(a.user.id, householdTx.id)).id).toBe(householdTx.id);
    await settleHouseholdMonth(a.user.id, hh.id, yearMonth);

    const beforeUpdate = await getBalancesOverview(b.user.id);
    const updated = await updateTransaction(a.user.id, householdTx.id, {
      amountMinor: "600",
    });
    expect(updated.amountMinor).toBe(600n);
    expect(updated.updatedByUserId).toBe(a.user.id);
    const afterUpdate = await getBalancesOverview(b.user.id);
    expect(
      afterUpdate.accounts.find((row) => row.accountId === b.account.id)?.currentBalanceMinor,
    ).toBe(
      (beforeUpdate.accounts.find((row) => row.accountId === b.account.id)?.currentBalanceMinor ??
        0n) - 100n,
    );
    expect((await getSettlement(a.user.id, hh.id, yearMonth)).status).toBe("stale");

    await expect(
      updateTransaction(a.user.id, personal.id, { amountMinor: "301" }),
    ).rejects.toMatchObject({ code: "forbidden" });

    await expect(deleteTransaction(a.user.id, personal.id)).rejects.toMatchObject({
      code: "forbidden",
    });

    await expect(getTransactionForActor(outsider.user.id, householdTx.id)).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(
      updateTransaction(outsider.user.id, householdTx.id, {
        amountMinor: "601",
      }),
    ).rejects.toMatchObject({ code: "forbidden" });

    const proxy = await createTransaction(a.user.id, {
      type: "expense",
      title: "Proxy then untagged",
      amountMinor: "700",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      effectiveAt: new Date().toISOString(),
      householdId: hh.id,
      ownerUserId: b.user.id,
    });
    const untagged = await updateTransaction(a.user.id, proxy.id, {
      householdId: null,
    });
    expect(untagged.householdId).toBeNull();
    expect(untagged.createdViaProxy).toBe(true);
    expect((await getTransactionForActor(a.user.id, proxy.id)).id).toBe(proxy.id);

    await deleteTransaction(a.user.id, proxy.id);
    const softDeleted = await prisma.transaction.findUnique({ where: { id: proxy.id } });
    expect(softDeleted).not.toBeNull();
    expect(softDeleted?.voidedAt).not.toBeNull();
  });

  it("settlement treats designated owner as payer not recorder", async () => {
    const { a, b, hh } = await twoMemberHousehold();
    const now = new Date();
    const yearMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

    await createTransaction(a.user.id, {
      type: "expense",
      title: "Proxy rent",
      amountMinor: "10000",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      effectiveAt: now.toISOString(),
      householdId: hh.id,
      ownerUserId: b.user.id,
    });

    const settled = await settleHouseholdMonth(a.user.id, hh.id, yearMonth);
    expect(settled.transfers).toHaveLength(1);
    expect(settled.transfers[0]).toMatchObject({
      fromUserId: a.user.id,
      toUserId: b.user.id,
      amountMinor: "5000",
    });
  });
});
