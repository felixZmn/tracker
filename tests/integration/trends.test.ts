import { afterEach, describe, expect, it } from "vitest";
import { cleanupUser, createTestUser } from "./helpers";
import { createHousehold } from "@/src/server/services/household-service";
import { acceptInvite, createInvite, equalShares } from "@/src/server/services/invite-service";
import { createCategory } from "@/src/server/services/category-service";
import { createAccount } from "@/src/server/services/account-service";
import { createTransaction } from "@/src/server/services/transaction-service";
import { createTransfer } from "@/src/server/services/transfer-service";
import { settleHouseholdMonth } from "@/src/server/services/settlement-service";
import { getCashflowOverview } from "@/src/server/services/cashflow-service";
import {
  getPersonalTrends,
  serializeTrendOverview,
} from "@/src/server/services/trend-service";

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

function addUtcMonths(yearMonth: string, delta: number): string {
  const [y, m] = yearMonth.split("-").map(Number);
  const d = new Date(Date.UTC(y!, m! - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

describe.skipIf(!hasDb)("personal trends settlements", () => {
  it("matches personal cashflow totals for a grocery + received month", async () => {
    const a = await createTestUser("tr1a");
    const b = await createTestUser("tr1b");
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

    const cashflow = await getCashflowOverview(a.user.id, yearMonth);
    const trends = await getPersonalTrends(a.user.id, yearMonth, 6);
    const month = trends.months.find((m) => m.yearMonth === yearMonth);
    expect(month).toBeDefined();
    expect(month!.incomeTotalMinor).toBe(BigInt(cashflow.incomeTotalMinor));
    expect(month!.expenseTotalMinor).toBe(BigInt(cashflow.expenseTotalMinor));

    const serialized = serializeTrendOverview(trends);
    const sample = serialized.months[0];
    expect(Object.keys(sample!).sort()).toEqual([
      "expenseTotalMinor",
      "incomeTotalMinor",
      "yearMonth",
    ]);
  });

  it("matches ordinary-only totals in a month with no settlements", async () => {
    const a = await createTestUser("tr2");
    userIds.push(a.user.id);
    await createTransaction(a.user.id, {
      type: "income",
      title: "Salary",
      amountMinor: "300000",
      accountId: a.account.id,
      categoryId: a.incomeCat.id,
      effectiveAt: "2026-07-10T09:00:00.000Z",
    });
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Rent",
      amountMinor: "120000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: "2026-07-11T09:00:00.000Z",
    });

    const cashflow = await getCashflowOverview(a.user.id, "2026-07");
    const trends = await getPersonalTrends(a.user.id, "2026-07", 3);
    const month = trends.months.find((m) => m.yearMonth === "2026-07");
    expect(month!.incomeTotalMinor).toBe(BigInt(cashflow.incomeTotalMinor));
    expect(month!.expenseTotalMinor).toBe(BigInt(cashflow.expenseTotalMinor));
    expect(month!.incomeTotalMinor).toBe(300000n);
    expect(month!.expenseTotalMinor).toBe(120000n);
  });

  it("does not change trend totals for an own-account transfer", async () => {
    const a = await createTestUser("tr3a");
    const b = await createTestUser("tr3b");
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

    const before = await getPersonalTrends(a.user.id, yearMonth, 3);
    const beforeMonth = before.months.find((m) => m.yearMonth === yearMonth)!;

    const savings = await createAccount(a.user.id, { name: "Savings" });
    await createTransfer(a.user.id, {
      fromAccountId: a.account.id,
      toAccountId: savings.id,
      amountMinor: "9999",
      title: "Move",
      effectiveAt: paidAt,
    });

    const after = await getPersonalTrends(a.user.id, yearMonth, 3);
    const afterMonth = after.months.find((m) => m.yearMonth === yearMonth)!;
    expect(afterMonth.incomeTotalMinor).toBe(beforeMonth.incomeTotalMinor);
    expect(afterMonth.expenseTotalMinor).toBe(beforeMonth.expenseTotalMinor);
  });

  it("does not include this user's settlement amounts for another user", async () => {
    const a = await createTestUser("tr4a");
    const b = await createTestUser("tr4b");
    const stranger = await createTestUser("tr4s");
    userIds.push(a.user.id, b.user.id, stranger.user.id);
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

    const other = await getPersonalTrends(stranger.user.id, yearMonth, 3);
    const month = other.months.find((m) => m.yearMonth === yearMonth)!;
    expect(month.incomeTotalMinor).toBe(0n);
    expect(month.expenseTotalMinor).toBe(0n);
  });

  it("does not carry a settlement into the following month's trend bucket", async () => {
    const a = await createTestUser("tr5a");
    const b = await createTestUser("tr5b");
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

    const nextMonth = addUtcMonths(yearMonth, 1);
    const trends = await getPersonalTrends(a.user.id, nextMonth, 3);
    const next = trends.months.find((m) => m.yearMonth === nextMonth)!;
    expect(next.incomeTotalMinor).toBe(0n);
    expect(next.expenseTotalMinor).toBe(0n);
  });
});
