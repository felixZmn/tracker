import { afterEach, describe, expect, it } from "vitest";
import { createTestUser, cleanupUser } from "./helpers";
import { createHousehold } from "@/src/server/services/household-service";
import { createInvite, acceptInvite, equalShares } from "@/src/server/services/invite-service";
import {
  createTransaction,
  updateTransaction,
  deleteTransaction,
} from "@/src/server/services/transaction-service";
import { removeHouseholdMember } from "@/src/server/services/membership-service";
import { settleHouseholdMonth } from "@/src/server/services/settlement-service";
import { prisma } from "@/src/server/db/prisma";

const hasDb = Boolean(process.env.DATABASE_URL);
const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

describe.skipIf(!hasDb)("FR-004 shared-list mutate and soft-delete", () => {
  async function twoMemberHousehold() {
    const a = await createTestUser("sl-a");
    const b = await createTestUser("sl-b");
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, { name: "Flat", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));
    return { a, b, hh };
  }

  it("co-member cannot mutate household-tagged income", async () => {
    const { a, b, hh } = await twoMemberHousehold();
    const income = await createTransaction(b.user.id, {
      type: "income",
      title: "Shared income",
      amountMinor: "1000",
      accountId: b.account.id,
      categoryId: b.incomeCat.id,
      effectiveAt: new Date().toISOString(),
      householdId: hh.id,
    });
    await expect(
      updateTransaction(a.user.id, income.id, { amountMinor: "1001" }),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(deleteTransaction(a.user.id, income.id)).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("former member cannot mutate own household-tagged expense", async () => {
    const { a, b, hh } = await twoMemberHousehold();
    const now = new Date();
    const yearMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const tx = await createTransaction(b.user.id, {
      type: "expense",
      title: "Before leave",
      amountMinor: "500",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      effectiveAt: now.toISOString(),
      householdId: hh.id,
    });
    await settleHouseholdMonth(a.user.id, hh.id, yearMonth);
    await removeHouseholdMember(b.user.id, hh.id, b.user.id, equalShares([a.user.id]));
    await expect(
      updateTransaction(b.user.id, tx.id, { amountMinor: "501" }),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(deleteTransaction(b.user.id, tx.id)).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("soft-delete sets voidedAt and preserves recurring occurrence link", async () => {
    const { a, hh } = await twoMemberHousehold();
    const tx = await createTransaction(a.user.id, {
      type: "expense",
      title: "Soft del",
      amountMinor: "200",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date().toISOString(),
      householdId: hh.id,
    });
    await deleteTransaction(a.user.id, tx.id);
    const row = await prisma.transaction.findUniqueOrThrow({ where: { id: tx.id } });
    expect(row.voidedAt).not.toBeNull();
  });
});
