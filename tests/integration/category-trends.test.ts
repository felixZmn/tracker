import { afterEach, describe, expect, it } from "vitest";
import { cleanupUser, createTestUser } from "./helpers";
import { createHousehold } from "@/src/server/services/household-service";
import { acceptInvite, createInvite, equalShares } from "@/src/server/services/invite-service";
import { createCategory } from "@/src/server/services/category-service";
import { createAccount } from "@/src/server/services/account-service";
import { createTransaction, updateTransaction } from "@/src/server/services/transaction-service";
import { createTransfer } from "@/src/server/services/transfer-service";
import { settleHouseholdMonth } from "@/src/server/services/settlement-service";
import { getCashflowOverview } from "@/src/server/services/cashflow-service";
import {
  getPersonalCategoryTrends,
  getPersonalTrends,
  serializeCategoryTrendOverview,
} from "@/src/server/services/trend-service";

const hasDb = !!process.env.DATABASE_URL;
const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

function seriesTotal(
  overview: Awaited<ReturnType<typeof getPersonalCategoryTrends>>,
  label: string,
  yearMonth: string,
): bigint | undefined {
  const series = overview.categories.find((c) => c.label === label);
  return series?.months.find((m) => m.yearMonth === yearMonth)?.expenseTotalMinor;
}

describe.skipIf(!hasDb)("personal category trends", () => {
  it("sums Groceries across months and matches the Sankey node", async () => {
    const a = await createTestUser("ct1");
    userIds.push(a.user.id);
    const groceries = await createCategory(a.user.id, { name: "Groceries", kind: "expense" });
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Groceries Jul",
      amountMinor: "80",
      accountId: a.account.id,
      categoryId: groceries.id,
      effectiveAt: "2026-07-10T12:00:00.000Z",
    });
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Groceries Aug",
      amountMinor: "40",
      accountId: a.account.id,
      categoryId: groceries.id,
      effectiveAt: "2026-08-10T12:00:00.000Z",
    });

    const overview = await getPersonalCategoryTrends(a.user.id, "2026-08", 6);
    expect(seriesTotal(overview, "Groceries", "2026-07")).toBe(80n);
    expect(seriesTotal(overview, "Groceries", "2026-08")).toBe(40n);

    const cashflow = await getCashflowOverview(a.user.id, "2026-08");
    expect(cashflow.expenses.find((n) => n.label === "Groceries")?.amountMinor).toBe("40");
    expect(seriesTotal(overview, "Groceries", "2026-08")?.toString()).toBe(
      cashflow.expenses.find((n) => n.label === "Groceries")?.amountMinor,
    );
  });

  it("uses Uncategorized and keeps a full household grocery amount", async () => {
    const a = await createTestUser("ct2a");
    const b = await createTestUser("ct2b");
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, { name: "Flat", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));

    const groceries = await createCategory(a.user.id, { name: "Groceries", kind: "expense" });
    const paidAt = new Date("2026-08-12T12:00:00.000Z");
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Groceries",
      amountMinor: "100",
      accountId: a.account.id,
      categoryId: groceries.id,
      effectiveAt: paidAt,
      householdId: hh.id,
    });
    const uncategorized = await createTransaction(a.user.id, {
      type: "expense",
      title: "Misc",
      amountMinor: "7",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: paidAt,
    });
    await updateTransaction(a.user.id, uncategorized.id, { categoryId: null });
    await settleHouseholdMonth(a.user.id, hh.id, "2026-08");

    const overview = await getPersonalCategoryTrends(a.user.id, "2026-08", 6);
    expect(seriesTotal(overview, "Groceries", "2026-08")).toBe(100n);
    expect(seriesTotal(overview, "Uncategorized", "2026-08")).toBe(7n);
    expect(overview.categories.every((c) => !c.label.startsWith("Settlements "))).toBe(true);
  });

  it("does not change series for an own-account transfer", async () => {
    const a = await createTestUser("ct3");
    userIds.push(a.user.id);
    const groceries = await createCategory(a.user.id, { name: "Groceries", kind: "expense" });
    const paidAt = new Date("2026-08-12T12:00:00.000Z");
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Groceries",
      amountMinor: "40",
      accountId: a.account.id,
      categoryId: groceries.id,
      effectiveAt: paidAt,
    });
    const before = await getPersonalCategoryTrends(a.user.id, "2026-08", 6);
    const savings = await createAccount(a.user.id, { name: "Savings" });
    await createTransfer(a.user.id, {
      fromAccountId: a.account.id,
      toAccountId: savings.id,
      amountMinor: "9999",
      title: "Move",
      effectiveAt: paidAt,
    });
    const after = await getPersonalCategoryTrends(a.user.id, "2026-08", 6);
    expect(seriesTotal(after, "Groceries", "2026-08")).toBe(
      seriesTotal(before, "Groceries", "2026-08"),
    );
  });

  it("omits a July expense from a window ending in June", async () => {
    const a = await createTestUser("ct4");
    userIds.push(a.user.id);
    const groceries = await createCategory(a.user.id, { name: "Groceries", kind: "expense" });
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Groceries Jul",
      amountMinor: "80",
      accountId: a.account.id,
      categoryId: groceries.id,
      effectiveAt: "2026-07-10T12:00:00.000Z",
    });
    const overview = await getPersonalCategoryTrends(a.user.id, "2026-06", 6);
    expect(overview.categories).toEqual([]);
    expect(overview.defaultCategoryLabel).toBeNull();
    expect(overview.months[overview.months.length - 1]).toBe("2026-06");
  });

  it("does not include this user's amounts for another user and omits the other user's expenses", async () => {
    const a = await createTestUser("ct5a");
    const b = await createTestUser("ct5b");
    userIds.push(a.user.id, b.user.id);
    const groceriesA = await createCategory(a.user.id, { name: "Groceries", kind: "expense" });
    const groceriesB = await createCategory(b.user.id, { name: "Groceries", kind: "expense" });
    await createTransaction(a.user.id, {
      type: "expense",
      title: "A groceries",
      amountMinor: "50",
      accountId: a.account.id,
      categoryId: groceriesA.id,
      effectiveAt: "2026-08-10T12:00:00.000Z",
    });
    await createTransaction(b.user.id, {
      type: "expense",
      title: "B groceries",
      amountMinor: "90",
      accountId: b.account.id,
      categoryId: groceriesB.id,
      effectiveAt: "2026-08-10T12:00:00.000Z",
    });

    const aOverview = await getPersonalCategoryTrends(a.user.id, "2026-08", 6);
    const bOverview = await getPersonalCategoryTrends(b.user.id, "2026-08", 6);
    expect(seriesTotal(aOverview, "Groceries", "2026-08")).toBe(50n);
    expect(seriesTotal(bOverview, "Groceries", "2026-08")).toBe(90n);
  });

  it("uses the same UTC window as personal income vs expense trends", async () => {
    const a = await createTestUser("ct6");
    userIds.push(a.user.id);
    const overview = await getPersonalCategoryTrends(a.user.id, "2026-08", 6);
    const trends = await getPersonalTrends(a.user.id, "2026-08", 6);
    expect(overview.endMonth).toBe("2026-08");
    expect(overview.months).toHaveLength(6);
    expect(overview.months[overview.months.length - 1]).toBe("2026-08");
    expect(overview.months).toEqual(trends.months.map((m) => m.yearMonth));
    expect(overview.categories).toEqual([]);
    expect(overview.defaultCategoryLabel).toBeNull();

    const serialized = serializeCategoryTrendOverview(overview);
    expect(serialized.defaultCategoryLabel).toBeNull();
    expect(serialized.months).toEqual(overview.months);
  });
});
