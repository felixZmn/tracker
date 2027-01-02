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
  getHouseholdSpendByMember,
} from "@/src/server/services/household-cashflow-service";
import { getWhoOwesWhom } from "@/src/server/services/who-owes-service";
import { currentUtcYearMonth, moneyToString } from "@/src/server/api/serialize";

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

function amountOf(
  card: Awaited<ReturnType<typeof getHouseholdSpendByMember>>,
  userId: string,
): bigint {
  const line = card.members.find((member) => member.userId === userId);
  expect(line, userId).toBeDefined();
  return line!.amountMinor;
}

describe.skipIf(!hasDb)("household spend by member", () => {
  it("lists every current member with exact amounts for both viewers", async () => {
    const { a, b, hh } = await pair("hsb1");
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Rent",
      amountMinor: "100",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-12-02T12:00:00.000Z"),
      householdId: hh.id,
    });
    await createTransaction(b.user.id, {
      type: "income",
      title: "Salary share",
      amountMinor: "250",
      accountId: b.account.id,
      categoryId: b.incomeCat.id,
      effectiveAt: new Date("2026-12-03T12:00:00.000Z"),
      householdId: hh.id,
    });

    const forA = await getHouseholdSpendByMember(a.user.id, hh.id, "2026-12");
    const forB = await getHouseholdSpendByMember(b.user.id, hh.id, "2026-12");

    expect(forA.currency).toBe("EUR");
    expect(forA.yearMonth).toBe("2026-12");
    expect(forA.totalMinor).toBe(100n);
    expect(forA.members).toEqual(forB.members);
    expect(forA.totalMinor).toBe(forB.totalMinor);
    expect(amountOf(forA, a.user.id)).toBe(100n);
    expect(amountOf(forA, b.user.id)).toBe(0n);
    expect(forA.members.find((member) => member.userId === a.user.id)?.label).toBe(
      a.user.displayName,
    );
    expect(forA.members.find((member) => member.userId === b.user.id)?.label).toBe(
      b.user.displayName,
    );
  });

  it("omits a voided household expense", async () => {
    const { a, b, hh } = await pair("hsb2");
    const doomed = await createTransaction(a.user.id, {
      type: "expense",
      title: "Void me",
      amountMinor: "15",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-12-05T12:00:00.000Z"),
      householdId: hh.id,
    });
    await deleteTransaction(a.user.id, doomed.id);

    const card = await getHouseholdSpendByMember(a.user.id, hh.id, "2026-12");
    expect(card.totalMinor).toBe(0n);
    expect(amountOf(card, a.user.id)).toBe(0n);
    expect(amountOf(card, b.user.id)).toBe(0n);
  });

  it("credits a proxy expense to the person it belongs to", async () => {
    const { a, b, hh } = await pair("hsb3");
    await createTransaction(a.user.id, {
      type: "expense",
      title: "For Bea",
      amountMinor: "40",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      effectiveAt: new Date("2026-12-04T12:00:00.000Z"),
      householdId: hh.id,
      ownerUserId: b.user.id,
    });

    const card = await getHouseholdSpendByMember(a.user.id, hh.id, "2026-12");
    expect(amountOf(card, b.user.id)).toBe(40n);
    expect(amountOf(card, a.user.id)).toBe(0n);
    expect(card.totalMinor).toBe(40n);
  });

  it("orders by amount, then label, then email", async () => {
    const { a, b, hh } = await pair("hsb4");
    const low = a.user.id < b.user.id ? a : b;
    const high = low === a ? b : a;
    await prisma.user.update({
      where: { id: high.user.id },
      data: { displayName: "Zoe" },
    });
    await prisma.user.update({
      where: { id: low.user.id },
      data: { displayName: "Ada" },
    });
    const larger = await createTransaction(high.user.id, {
      type: "expense",
      title: "Large",
      amountMinor: "200",
      accountId: high.account.id,
      categoryId: high.expenseCat.id,
      effectiveAt: new Date("2026-12-02T12:00:00.000Z"),
      householdId: hh.id,
    });
    await createTransaction(low.user.id, {
      type: "expense",
      title: "Small",
      amountMinor: "100",
      accountId: low.account.id,
      categoryId: low.expenseCat.id,
      effectiveAt: new Date("2026-12-03T12:00:00.000Z"),
      householdId: hh.id,
    });

    const byAmount = await getHouseholdSpendByMember(a.user.id, hh.id, "2026-12");
    expect(byAmount.members.map((member) => member.userId)).toEqual([high.user.id, low.user.id]);

    await updateTransaction(high.user.id, larger.id, { amountMinor: "100" });
    const byLabel = await getHouseholdSpendByMember(a.user.id, hh.id, "2026-12");
    expect(byLabel.members.map((member) => member.label)).toEqual(["Ada", "Zoe"]);

    await prisma.user.update({
      where: { id: high.user.id },
      data: { displayName: "Alex", email: "a-tie@example.com" },
    });
    await prisma.user.update({
      where: { id: low.user.id },
      data: { displayName: "Alex", email: "b-tie@example.com" },
    });
    const byEmail = await getHouseholdSpendByMember(a.user.id, hh.id, "2026-12");
    expect(byEmail.members.map((member) => member.userId)).toEqual([high.user.id, low.user.id]);
    expect(byEmail.members.every((member) => member.label === "Alex")).toBe(true);
  });

  it("keeps a former member's spending and denies the former member", async () => {
    const { a, b, hh } = await pair("hsb5");
    await createTransaction(b.user.id, {
      type: "expense",
      title: "Bea groceries",
      amountMinor: "80",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      effectiveAt: new Date("2026-12-06T12:00:00.000Z"),
      householdId: hh.id,
    });
    await settleHouseholdMonth(a.user.id, hh.id, "2026-12");
    await removeHouseholdMember(a.user.id, hh.id, b.user.id);

    const card = await getHouseholdSpendByMember(a.user.id, hh.id, "2026-12");
    expect(amountOf(card, b.user.id)).toBe(80n);
    expect(amountOf(card, a.user.id)).toBe(0n);
    expect(card.totalMinor).toBe(80n);
    await expect(getHouseholdSpendByMember(b.user.id, hh.id, "2026-12")).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("denies a stranger and a pending invitee, and omits the invitee", async () => {
    const { a, hh } = await pair("hsb6");
    const stranger = await createTestUser("hsb6s");
    const pending = await createTestUser("hsb6p");
    userIds.push(stranger.user.id, pending.user.id);
    await createInvite(a.user.id, hh.id, pending.user.email!);

    await expect(
      getHouseholdSpendByMember(stranger.user.id, hh.id, "2026-12"),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      getHouseholdSpendByMember(pending.user.id, hh.id, "2026-12"),
    ).rejects.toMatchObject({ code: "forbidden" });

    const card = await getHouseholdSpendByMember(a.user.id, hh.id, "2026-12");
    expect(card.members.some((member) => member.userId === pending.user.id)).toBe(false);
    expect(card.members.some((member) => member.userId === stranger.user.id)).toBe(false);
  });

  it("counts only this household's expenses and matches the expense total", async () => {
    const { a, b, hh } = await pair("hsb7");
    const other = await createHousehold(a.user.id, { name: "Other", currency: "EUR" });
    const kept = await createTransaction(a.user.id, {
      type: "expense",
      title: "Kept",
      amountMinor: "100",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-12-02T12:00:00.000Z"),
      householdId: hh.id,
    });
    await createTransaction(b.user.id, {
      type: "income",
      title: "Income",
      amountMinor: "250",
      accountId: b.account.id,
      categoryId: b.incomeCat.id,
      effectiveAt: new Date("2026-12-03T12:00:00.000Z"),
      householdId: hh.id,
    });
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Personal",
      amountMinor: "15",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-12-04T12:00:00.000Z"),
    });
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Other household",
      amountMinor: "30",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-12-05T12:00:00.000Z"),
      householdId: other.id,
    });
    await createTransaction(a.user.id, {
      type: "expense",
      title: "November",
      amountMinor: "70",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-11-15T12:00:00.000Z"),
      householdId: hh.id,
    });
    const savings = await createAccount(a.user.id, { name: "Savings" });
    await createTransfer(a.user.id, {
      fromAccountId: a.account.id,
      toAccountId: savings.id,
      amountMinor: "9999",
      title: "Move",
      effectiveAt: new Date("2026-12-06T12:00:00.000Z"),
    });

    const before = await getWhoOwesWhom(a.user.id, hh.id, "2026-12");
    const card = await getHouseholdSpendByMember(a.user.id, hh.id, "2026-12");
    const after = await getWhoOwesWhom(a.user.id, hh.id, "2026-12");

    expect(card.totalMinor).toBe(100n);
    expect(amountOf(card, a.user.id)).toBe(100n);
    expect(amountOf(card, b.user.id)).toBe(0n);
    expect(moneyToString(card.totalMinor)).toBe(
      (await getHouseholdCashflowOverview(a.user.id, hh.id, "2026-12")).expenseTotalMinor,
    );
    expect(after.obligations).toEqual(before.obligations);

    const november = await getHouseholdSpendByMember(a.user.id, hh.id, "2026-11");
    expect(november.totalMinor).toBe(70n);
    expect(amountOf(november, a.user.id)).toBe(70n);

    await updateTransaction(a.user.id, kept.id, { amountMinor: "40" });
    const updated = await getHouseholdSpendByMember(a.user.id, hh.id, "2026-12");
    expect(amountOf(updated, a.user.id)).toBe(40n);
    expect(updated.totalMinor).toBe(40n);
    expect(moneyToString(updated.totalMinor)).toBe(
      (await getHouseholdCashflowOverview(a.user.id, hh.id, "2026-12")).expenseTotalMinor,
    );

    await settleHouseholdMonth(a.user.id, hh.id, "2026-12");
    const settled = await getHouseholdSpendByMember(a.user.id, hh.id, "2026-12");
    expect(settled.totalMinor).toBe(40n);
  });

  it("keeps the full expense on its owner when the split is even", async () => {
    const { a, b, hh } = await pair("hsb10");
    // Invite splits take effect at accept time, so the even-split expense must
    // land in the current month after the pair is formed.
    const effectiveAt = new Date();
    const yearMonth = currentUtcYearMonth(effectiveAt);
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Rent",
      amountMinor: "100",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt,
      householdId: hh.id,
    });

    const before = await getWhoOwesWhom(a.user.id, hh.id, yearMonth);
    const card = await getHouseholdSpendByMember(a.user.id, hh.id, yearMonth);
    const after = await getWhoOwesWhom(a.user.id, hh.id, yearMonth);

    expect(amountOf(card, a.user.id)).toBe(100n);
    expect(amountOf(card, b.user.id)).toBe(0n);
    expect(card.totalMinor).toBe(100n);
    expect(before.obligations).toEqual([
      { fromUserId: b.user.id, toUserId: a.user.id, amountMinor: 50n },
    ]);
    expect(after.obligations).toEqual(before.obligations);
  });

  it("lists current members at zero when the month has no household expenses", async () => {
    const { a, b, hh } = await pair("hsb8");
    await prisma.user.update({ where: { id: a.user.id }, data: { displayName: "Ada" } });
    await prisma.user.update({ where: { id: b.user.id }, data: { displayName: "Bea" } });

    const card = await getHouseholdSpendByMember(a.user.id, hh.id, "2026-07");
    expect(card.totalMinor).toBe(0n);
    expect(card.members.map((member) => member.userId)).toEqual([a.user.id, b.user.id]);
    expect(card.members.map((member) => member.amountMinor)).toEqual([0n, 0n]);
  });

  it("drops a former member whose included spending is zero", async () => {
    const { a, b, hh } = await pair("hsb9");
    const c = await createTestUser("hsb9c");
    userIds.push(c.user.id);
    const invite = await createInvite(a.user.id, hh.id, c.user.email!);
    await acceptInvite(c.user.id, invite.id, equalShares([a.user.id, b.user.id, c.user.id]));
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Shared",
      amountMinor: "90",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-12-08T12:00:00.000Z"),
      householdId: hh.id,
    });

    const before = await getHouseholdSpendByMember(a.user.id, hh.id, "2026-12");
    expect(amountOf(before, c.user.id)).toBe(0n);

    await settleHouseholdMonth(a.user.id, hh.id, "2026-12");
    await removeHouseholdMember(a.user.id, hh.id, c.user.id);

    const after = await getHouseholdSpendByMember(a.user.id, hh.id, "2026-12");
    expect(after.members.some((member) => member.userId === c.user.id)).toBe(false);
    expect(amountOf(after, a.user.id)).toBe(90n);
    expect(amountOf(after, b.user.id)).toBe(0n);
    expect(after.totalMinor).toBe(90n);
  });
});
