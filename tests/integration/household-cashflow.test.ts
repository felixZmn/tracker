import { afterEach, describe, expect, it } from "vitest";
import { cleanupUser, createTestUser } from "./helpers";
import {
  createHousehold,
  getHouseholdForMember,
} from "@/src/server/services/household-service";
import { acceptInvite, createInvite, equalShares } from "@/src/server/services/invite-service";
import { createCategory } from "@/src/server/services/category-service";
import { createTransaction } from "@/src/server/services/transaction-service";
import { settleHouseholdMonth } from "@/src/server/services/settlement-service";
import {
  getHouseholdCashflowOverview,
  getHouseholdTrends,
} from "@/src/server/services/household-cashflow-service";

const hasDb = !!process.env.DATABASE_URL;
const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

function utcYearMonth(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

describe.skipIf(!hasDb)("household cashflow excludes settlements", () => {
  it("keeps household grocery totals and omits settlement labels", async () => {
    const a = await createTestUser("hc1a");
    const b = await createTestUser("hc1b");
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, { name: "Flat", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));

    const groceries = await createCategory(a.user.id, { name: "Groceries", kind: "expense" });
    const paidAt = new Date();
    const yearMonth = utcYearMonth(paidAt);
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Groceries",
      amountMinor: "100",
      accountId: a.account.id,
      categoryId: groceries.id,
      effectiveAt: paidAt,
      householdId: hh.id,
    });
    await settleHouseholdMonth(a.user.id, hh.id, yearMonth);

    const overview = await getHouseholdCashflowOverview(a.user.id, hh.id, yearMonth);
    expect(overview.expenses.find((n) => n.label === "Groceries")?.amountMinor).toBe("100");
    expect(overview.expenseTotalMinor).toBe("100");
    expect(overview.incomeTotalMinor).toBe("0");
    expect(overview.incomes.every((n) => !n.label.startsWith("Settlements "))).toBe(true);
    expect(overview.expenses.every((n) => !n.label.startsWith("Settlements "))).toBe(true);
    expect(overview.leftoverMinor).toBe("-100");

    const trends = await getHouseholdTrends(a.user.id, hh.id, yearMonth, 3);
    const month = trends.months.find((m) => m.yearMonth === yearMonth)!;
    expect(month.incomeTotalMinor).toBe(0n);
    expect(month.expenseTotalMinor).toBe(100n);
  });

  it("denies a non-member household cashflow and trends", async () => {
    const a = await createTestUser("hc2a");
    const stranger = await createTestUser("hc2s");
    userIds.push(a.user.id, stranger.user.id);
    const hh = await createHousehold(a.user.id, { name: "Flat", currency: "EUR" });
    const yearMonth = utcYearMonth(new Date());

    await expect(getHouseholdForMember(stranger.user.id, hh.id)).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(
      getHouseholdCashflowOverview(stranger.user.id, hh.id, yearMonth),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      getHouseholdTrends(stranger.user.id, hh.id, yearMonth),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});
