import { afterEach, describe, expect, it } from "vitest";
import { createTestUser, cleanupUser } from "./helpers";
import { createHousehold } from "@/src/server/services/household-service";
import { createInvite, acceptInvite, equalShares } from "@/src/server/services/invite-service";
import {
  createRecurringDefinition,
  patchRecurringDefinition,
  runAllDueRecurring,
} from "@/src/server/services/recurring-service";
import { removeHouseholdMember } from "@/src/server/services/membership-service";
import { createTransaction } from "@/src/server/services/transaction-service";
import { prisma } from "@/src/server/db/prisma";

const hasDb = Boolean(process.env.DATABASE_URL);
const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

describe.skipIf(!hasDb)("household proxy recurring", () => {
  async function twoMemberHousehold(suffix: string) {
    const a = await createTestUser(`${suffix}-a`);
    const b = await createTestUser(`${suffix}-b`);
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, {
      name: `RFlat ${suffix}`,
      currency: "EUR",
    });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));
    return { a, b, hh };
  }

  it("generates once for the designated owner and leaves past rows unchanged", async () => {
    const { a, b, hh } = await twoMemberHousehold("generate");
    const outsider = await createTestUser("recurring-outsider");
    userIds.push(outsider.user.id);
    const now = new Date();
    const yearMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const def = await createRecurringDefinition(a.user.id, {
      kind: "expense",
      title: "B rent share",
      amountMinor: "2000",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      dayOfMonth: now.getUTCDate(),
      householdId: hh.id,
      ownerUserId: b.user.id,
      active: true,
    });
    expect(def.userId).toBe(b.user.id);
    expect(def.createdByUserId).toBe(a.user.id);
    expect(def.updatedByUserId).toBe(a.user.id);

    await expect(
      createRecurringDefinition(outsider.user.id, {
        kind: "expense",
        title: "Unauthorized",
        amountMinor: "100",
        accountId: b.account.id,
        categoryId: b.expenseCat.id,
        dayOfMonth: now.getUTCDate(),
        householdId: hh.id,
        ownerUserId: b.user.id,
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      createRecurringDefinition(a.user.id, {
        kind: "income",
        title: "Income proxy",
        amountMinor: "100",
        accountId: b.account.id,
        categoryId: b.incomeCat.id,
        dayOfMonth: now.getUTCDate(),
        householdId: hh.id,
        ownerUserId: b.user.id,
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    // Make the current month's occurrence eligible without also creating catch-up.
    await prisma.recurringDefinition.update({
      where: { id: def.id },
      data: {
        createdAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
      },
    });

    const first = await runAllDueRecurring(now);
    expect(
      await prisma.recurringOccurrence.count({
        where: { definitionId: def.id, yearMonth },
      }),
    ).toBe(1);
    expect(first.createdCount).toBeGreaterThanOrEqual(0);

    await runAllDueRecurring(now);
    expect(
      await prisma.recurringOccurrence.count({
        where: { definitionId: def.id, yearMonth },
      }),
    ).toBe(1);

    const occurrence = await prisma.recurringOccurrence.findUniqueOrThrow({
      where: {
        definitionId_yearMonth: {
          definitionId: def.id,
          yearMonth,
        },
      },
      include: { transaction: true },
    });
    expect(occurrence.transaction).toMatchObject({
      userId: b.user.id,
      createdByUserId: a.user.id,
      updatedByUserId: a.user.id,
      createdViaProxy: true,
      accountId: b.account.id,
      amountMinor: 2000n,
    });

    await expect(
      patchRecurringDefinition(outsider.user.id, def.id, {
        amountMinor: "2100",
      }),
    ).rejects.toMatchObject({ code: "forbidden" });

    const patched = await patchRecurringDefinition(b.user.id, def.id, {
      ownerUserId: a.user.id,
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      amountMinor: "2500",
    });
    expect(patched).toMatchObject({
      userId: a.user.id,
      updatedByUserId: b.user.id,
      accountId: a.account.id,
      amountMinor: 2500n,
    });

    const unchanged = await prisma.transaction.findUniqueOrThrow({
      where: { id: occurrence.transactionId },
    });
    expect(unchanged).toMatchObject({
      id: occurrence.transactionId,
      userId: b.user.id,
      accountId: b.account.id,
      amountMinor: 2000n,
    });
  });

  it("auto-disables another member's definitions when they leave", async () => {
    const { a, b, hh } = await twoMemberHousehold("leave");
    const now = new Date();
    const def = await createRecurringDefinition(a.user.id, {
      kind: "expense",
      title: "B utilities",
      amountMinor: "1800",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      dayOfMonth: now.getUTCDate(),
      householdId: hh.id,
      ownerUserId: b.user.id,
      active: true,
    });

    await removeHouseholdMember(b.user.id, hh.id, b.user.id);
    const disabled = await prisma.recurringDefinition.findUniqueOrThrow({
      where: { id: def.id },
    });
    expect(disabled.active).toBe(false);
    expect(disabled.updatedByUserId).toBe(b.user.id);
    expect(await runAllDueRecurring(now)).toMatchObject({ createdCount: 0 });

    await expect(
      createTransaction(a.user.id, {
        type: "expense",
        title: "Former member",
        amountMinor: "100",
        accountId: b.account.id,
        categoryId: b.expenseCat.id,
        effectiveAt: now,
        householdId: hh.id,
        ownerUserId: b.user.id,
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});
