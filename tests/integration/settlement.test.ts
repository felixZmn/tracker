import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/src/server/db/prisma";
import { createTestUser, cleanupUser } from "./helpers";
import { createHousehold } from "@/src/server/services/household-service";
import { createInvite, acceptInvite, equalShares } from "@/src/server/services/invite-service";
import { createTransaction, updateTransaction } from "@/src/server/services/transaction-service";
import { settleHouseholdMonth, getSettlement } from "@/src/server/services/settlement-service";
import { removeHouseholdMember } from "@/src/server/services/membership-service";

const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

describe("settlement", () => {
  it("settles, stales on edit, re-settles; leave blocked while unsettled", async () => {
    const a = await createTestUser("sa");
    const b = await createTestUser("sb");
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, { name: "S", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));

    const effectiveAt = new Date();
    const yearMonth = `${effectiveAt.getUTCFullYear()}-${String(
      effectiveAt.getUTCMonth() + 1,
    ).padStart(2, "0")}`;
    const tx = await createTransaction(a.user.id, {
      type: "expense",
      title: "Rent",
      amountMinor: "10000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt,
      householdId: hh.id,
    });

    await expect(removeHouseholdMember(a.user.id, hh.id, a.user.id)).rejects.toMatchObject({
      code: "conflict",
    });

    const settled = await settleHouseholdMonth(a.user.id, hh.id, yearMonth);
    expect(settled.transfers.length).toBe(1);
    expect(settled.transfers[0]?.amountMinor).toBe("5000");

    await updateTransaction(a.user.id, tx.id, { title: "Rent updated" });
    const stale = await getSettlement(a.user.id, hh.id, yearMonth);
    expect(stale.status).toBe("stale");

    const again = await settleHouseholdMonth(a.user.id, hh.id, yearMonth);
    expect(again.status).toBe("active");

    const settlementTxs = await prisma.transaction.findMany({
      where: { settlementId: again.id, voidedAt: null },
    });
    expect(settlementTxs.length).toBe(2);
  });

  it("fails settle when member has no account", async () => {
    const a = await createTestUser("sc");
    const b = await createTestUser("sd");
    userIds.push(a.user.id, b.user.id);
    await prisma.transaction.deleteMany({ where: { userId: b.user.id } });
    await prisma.account.deleteMany({ where: { userId: b.user.id } });

    const hh = await createHousehold(a.user.id, { name: "NoAcc", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));
    // Date must be after accept so the 50/50 split (not the pre-accept 100% creator split) applies.
    const effectiveAt = new Date();
    const yearMonth = `${effectiveAt.getUTCFullYear()}-${String(
      effectiveAt.getUTCMonth() + 1,
    ).padStart(2, "0")}`;
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Groceries",
      amountMinor: "2000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt,
      householdId: hh.id,
    });

    await expect(settleHouseholdMonth(a.user.id, hh.id, yearMonth)).rejects.toMatchObject({
      code: "validation_error",
    });
  });

  it("settles shared household income as a refund against expenses", async () => {
    const a = await createTestUser("se");
    const b = await createTestUser("sf");
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, { name: "Refund", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));

    const effectiveAt = new Date();
    const yearMonth = `${effectiveAt.getUTCFullYear()}-${String(
      effectiveAt.getUTCMonth() + 1,
    ).padStart(2, "0")}`;
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Groceries",
      amountMinor: "10000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt,
      householdId: hh.id,
    });
    await createTransaction(a.user.id, {
      type: "income",
      title: "Groceries refund",
      amountMinor: "4000",
      accountId: a.account.id,
      categoryId: a.incomeCat.id,
      effectiveAt,
      householdId: hh.id,
    });

    const settled = await settleHouseholdMonth(a.user.id, hh.id, yearMonth);
    expect(settled.transfers).toEqual([
      expect.objectContaining({
        fromUserId: b.user.id,
        toUserId: a.user.id,
        amountMinor: "3000",
      }),
    ]);
  });
});
