import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/src/server/db/prisma";
import { cleanupUser, createTestUser } from "./helpers";
import { createAccount } from "@/src/server/services/account-service";
import { createHousehold } from "@/src/server/services/household-service";
import { acceptInvite, createInvite, equalShares } from "@/src/server/services/invite-service";
import { removeHouseholdMember } from "@/src/server/services/membership-service";
import { settleHouseholdMonth } from "@/src/server/services/settlement-service";
import { createTransfer } from "@/src/server/services/transfer-service";
import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
} from "@/src/server/services/transaction-service";
import {
  getHouseholdCashflowOverview,
  listHouseholdTransactions,
} from "@/src/server/services/household-cashflow-service";

const hasDb = !!process.env.DATABASE_URL;
const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

async function pair(suffix: string) {
  const a = await createTestUser(`${suffix}a`);
  const b = await createTestUser(`${suffix}b`);
  userIds.push(a.user.id, b.user.id);
  const hh = await createHousehold(a.user.id, { name: "Flat", currency: "EUR" });
  const invite = await createInvite(a.user.id, hh.id, b.user.email!);
  await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));
  return { a, b, hh };
}

function sumMinor(
  rows: { type: string; amountMinor: bigint }[],
  type: "income" | "expense",
): bigint {
  return rows
    .filter((row) => row.type === type)
    .reduce((total, row) => total + row.amountMinor, 0n);
}

describe.skipIf(!hasDb)("household transaction list", () => {
  it("lists every member's household income and expense with exact amounts", async () => {
    const { a, b, hh } = await pair("htl1");
    const expense = await createTransaction(a.user.id, {
      type: "expense",
      title: "Rent",
      amountMinor: "100",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-09-02T12:00:00.000Z"),
      householdId: hh.id,
    });
    const income = await createTransaction(b.user.id, {
      type: "income",
      title: "Salary share",
      amountMinor: "250",
      accountId: b.account.id,
      categoryId: b.incomeCat.id,
      effectiveAt: new Date("2026-09-01T12:00:00.000Z"),
      householdId: hh.id,
    });

    const forA = await listHouseholdTransactions(a.user.id, hh.id, "2026-09");
    const forB = await listHouseholdTransactions(b.user.id, hh.id, "2026-09");

    expect(forA.map((row) => row.id).sort()).toEqual(forB.map((row) => row.id).sort());
    expect(forA.map((row) => row.id).sort()).toEqual([expense.id, income.id].sort());

    const rent = forA.find((row) => row.id === expense.id);
    const salary = forA.find((row) => row.id === income.id);
    expect(rent?.amountMinor).toBe(100n);
    expect(salary?.amountMinor).toBe(250n);
    expect(rent?.user.displayName || rent?.user.email).toBeTruthy();
    expect(salary?.user.displayName || salary?.user.email).toBeTruthy();
    expect(rent?.userId).toBe(a.user.id);
    expect(salary?.userId).toBe(b.user.id);
  });

  it("orders by effective date, then by created time", async () => {
    const { a, hh } = await pair("htl2");
    const later = await createTransaction(a.user.id, {
      type: "expense",
      title: "Later",
      amountMinor: "10",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-09-20T12:00:00.000Z"),
      householdId: hh.id,
    });
    const earlier = await createTransaction(a.user.id, {
      type: "expense",
      title: "Earlier",
      amountMinor: "11",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-09-02T12:00:00.000Z"),
      householdId: hh.id,
    });
    await prisma.transaction.update({
      where: { id: later.id },
      data: { createdAt: new Date("2026-09-01T08:00:00.000Z") },
    });

    const sameDayFirst = await createTransaction(a.user.id, {
      type: "expense",
      title: "Same first",
      amountMinor: "12",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-09-10T12:00:00.000Z"),
      householdId: hh.id,
    });
    const sameDaySecond = await createTransaction(a.user.id, {
      type: "expense",
      title: "Same second",
      amountMinor: "13",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-09-10T12:00:00.000Z"),
      householdId: hh.id,
    });
    await prisma.transaction.update({
      where: { id: sameDayFirst.id },
      data: { createdAt: new Date("2026-09-10T08:00:00.000Z") },
    });
    await prisma.transaction.update({
      where: { id: sameDaySecond.id },
      data: { createdAt: new Date("2026-09-10T09:00:00.000Z") },
    });

    const rows = await listHouseholdTransactions(a.user.id, hh.id, "2026-09");
    expect(rows.map((row) => row.id)).toEqual([
      later.id,
      sameDaySecond.id,
      sameDayFirst.id,
      earlier.id,
    ]);
  });

  it("names the member who recorded a household expense for someone else", async () => {
    const { a, b, hh } = await pair("htl3");
    const proxy = await createTransaction(a.user.id, {
      type: "expense",
      title: "For Bea",
      amountMinor: "40",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      effectiveAt: new Date("2026-09-04T12:00:00.000Z"),
      householdId: hh.id,
      ownerUserId: b.user.id,
    });

    const rows = await listHouseholdTransactions(a.user.id, hh.id, "2026-09");
    const row = rows.find((item) => item.id === proxy.id);
    expect(row?.userId).toBe(b.user.id);
    expect(row?.createdByUserId).toBe(a.user.id);
    expect(row?.createdBy.id).toBe(a.user.id);
  });

  it("omits a voided household expense", async () => {
    const { a, hh } = await pair("htl4");
    const doomed = await createTransaction(a.user.id, {
      type: "expense",
      title: "Void me",
      amountMinor: "15",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-09-05T12:00:00.000Z"),
      householdId: hh.id,
    });
    await deleteTransaction(a.user.id, doomed.id);

    const rows = await listHouseholdTransactions(a.user.id, hh.id, "2026-09");
    expect(rows.some((row) => row.id === doomed.id)).toBe(false);
  });

  it("keeps a former member's household row for current members and denies the former member", async () => {
    const { a, b, hh } = await pair("htl5");
    const income = await createTransaction(b.user.id, {
      type: "income",
      title: "Bea income",
      amountMinor: "250",
      accountId: b.account.id,
      categoryId: b.incomeCat.id,
      effectiveAt: new Date("2026-09-01T12:00:00.000Z"),
      householdId: hh.id,
    });
    await settleHouseholdMonth(a.user.id, hh.id, "2026-09");
    await removeHouseholdMember(b.user.id, hh.id, b.user.id);

    const forA = await listHouseholdTransactions(a.user.id, hh.id, "2026-09");
    expect(forA.some((row) => row.id === income.id)).toBe(true);
    await expect(listHouseholdTransactions(b.user.id, hh.id, "2026-09")).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("denies a user who never joined", async () => {
    const { hh } = await pair("htl6");
    const stranger = await createTestUser("htl6s");
    userIds.push(stranger.user.id);

    await expect(
      listHouseholdTransactions(stranger.user.id, hh.id, "2026-09"),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("omits personal, other-household, transfer, settlement, and other-month rows", async () => {
    const { a, b, hh } = await pair("htl7");
    const other = await createHousehold(a.user.id, { name: "Other", currency: "EUR" });
    const kept = await createTransaction(a.user.id, {
      type: "expense",
      title: "Kept",
      amountMinor: "100",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-09-02T12:00:00.000Z"),
      householdId: hh.id,
    });
    const income = await createTransaction(b.user.id, {
      type: "income",
      title: "Kept income",
      amountMinor: "250",
      accountId: b.account.id,
      categoryId: b.incomeCat.id,
      effectiveAt: new Date("2026-09-03T12:00:00.000Z"),
      householdId: hh.id,
    });
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Personal",
      amountMinor: "15",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-09-04T12:00:00.000Z"),
    });
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Other household",
      amountMinor: "30",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-09-05T12:00:00.000Z"),
      householdId: other.id,
    });
    await createTransaction(a.user.id, {
      type: "expense",
      title: "August",
      amountMinor: "70",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-08-15T12:00:00.000Z"),
      householdId: hh.id,
    });
    const savings = await createAccount(a.user.id, { name: "Savings" });
    await createTransfer(a.user.id, {
      fromAccountId: a.account.id,
      toAccountId: savings.id,
      amountMinor: "9999",
      title: "Move",
      effectiveAt: new Date("2026-09-06T12:00:00.000Z"),
    });
    await settleHouseholdMonth(a.user.id, hh.id, "2026-09");

    const rows = await listHouseholdTransactions(a.user.id, hh.id, "2026-09");
    expect(rows.map((row) => row.id).sort()).toEqual([kept.id, income.id].sort());
    expect(rows.every((row) => row.type === "income" || row.type === "expense")).toBe(true);

    const cashflow = await getHouseholdCashflowOverview(a.user.id, hh.id, "2026-09");
    expect(sumMinor(rows, "income").toString()).toBe(cashflow.incomeTotalMinor);
    expect(sumMinor(rows, "expense").toString()).toBe(cashflow.expenseTotalMinor);

    const august = await listHouseholdTransactions(a.user.id, hh.id, "2026-08");
    expect(august.map((row) => row.title)).toEqual(["August"]);

    const empty = await listHouseholdTransactions(a.user.id, hh.id, "2026-07");
    expect(empty).toEqual([]);
  });

  it("lets a co-member edit a household expense and denies the edit after the owner leaves", async () => {
    const { a, b, hh } = await pair("htl8");
    const expense = await createTransaction(a.user.id, {
      type: "expense",
      title: "Groceries",
      amountMinor: "100",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-09-08T12:00:00.000Z"),
      householdId: hh.id,
    });

    await updateTransaction(b.user.id, expense.id, { amountMinor: "180" });
    const listed = await listHouseholdTransactions(b.user.id, hh.id, "2026-09");
    expect(listed.find((row) => row.id === expense.id)?.amountMinor).toBe(180n);
    const cashflow = await getHouseholdCashflowOverview(b.user.id, hh.id, "2026-09");
    expect(cashflow.expenseTotalMinor).toBe("180");

    await settleHouseholdMonth(a.user.id, hh.id, "2026-09");
    await removeHouseholdMember(a.user.id, hh.id, a.user.id);

    const still = await listHouseholdTransactions(b.user.id, hh.id, "2026-09");
    expect(still.some((row) => row.id === expense.id)).toBe(true);
    await expect(
      updateTransaction(b.user.id, expense.id, { amountMinor: "190" }),
    ).rejects.toMatchObject({ code: "forbidden" });
    const stored = await prisma.transaction.findUniqueOrThrow({ where: { id: expense.id } });
    expect(stored.amountMinor).toBe(180n);
  });
});
