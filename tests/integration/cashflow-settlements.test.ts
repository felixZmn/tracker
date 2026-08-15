import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/src/server/db/prisma";
import { cleanupUser, createTestUser } from "./helpers";
import { createHousehold } from "@/src/server/services/household-service";
import { acceptInvite, createInvite, equalShares } from "@/src/server/services/invite-service";
import { createCategory } from "@/src/server/services/category-service";
import { createAccount } from "@/src/server/services/account-service";
import { createTransaction, updateTransaction } from "@/src/server/services/transaction-service";
import { createTransfer } from "@/src/server/services/transfer-service";
import { settleHouseholdMonth } from "@/src/server/services/settlement-service";
import {
  getCashflowOverview,
  type CashflowOverview,
} from "@/src/server/services/cashflow-service";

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

function expectLeftoverIdentity(overview: CashflowOverview) {
  expect(overview.leftoverMinor).toBe(
    (BigInt(overview.incomeTotalMinor) - BigInt(overview.expenseTotalMinor)).toString(),
  );
}

function nodeAmount(
  overview: CashflowOverview,
  side: "incomes" | "expenses",
  label: string,
): string | undefined {
  return overview[side].find((n) => n.label === label)?.amountMinor;
}

type TestUser = Awaited<ReturnType<typeof createTestUser>>;

type LegParty = { userId: string; accountId: string; categoryId: string };

function party(user: TestUser, side: "from" | "to"): LegParty {
  return {
    userId: user.user.id,
    accountId: user.account.id,
    categoryId: side === "from" ? user.expenseCat.id : user.incomeCat.id,
  };
}

async function twoMembers(suffix: string, householdName: string) {
  const a = await createTestUser(`${suffix}a`);
  const b = await createTestUser(`${suffix}b`);
  userIds.push(a.user.id, b.user.id);
  const hh = await createHousehold(a.user.id, { name: householdName, currency: "EUR" });
  const invite = await createInvite(a.user.id, hh.id, b.user.email!);
  await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));
  return { a, b, hh };
}

async function insertSettlement(opts: {
  actorUserId: string;
  householdId: string;
  yearMonth: string;
  status?: "active" | "stale" | "voided";
  transfers: Array<{
    from: LegParty;
    to: LegParty;
    amountMinor: bigint;
    voidedAt?: Date | null;
    omitTransferOnTx?: boolean;
  }>;
}) {
  const settlement = await prisma.settlement.create({
    data: {
      householdId: opts.householdId,
      yearMonth: opts.yearMonth,
      status: opts.status ?? "active",
      createdByUserId: opts.actorUserId,
    },
  });
  const effectiveAt = new Date(
    Date.UTC(
      Number(opts.yearMonth.slice(0, 4)),
      Number(opts.yearMonth.slice(5, 7)) - 1,
      28,
      12,
    ),
  );
  const title = `Household settlement ${opts.yearMonth}`;

  for (const leg of opts.transfers) {
    const transfer = await prisma.settlementTransfer.create({
      data: {
        settlementId: settlement.id,
        fromUserId: leg.from.userId,
        toUserId: leg.to.userId,
        amountMinor: leg.amountMinor,
        currency: "EUR",
      },
    });
    const transferId = leg.omitTransferOnTx ? null : transfer.id;
    await prisma.transaction.create({
      data: {
        userId: leg.from.userId,
        createdByUserId: opts.actorUserId,
        updatedByUserId: opts.actorUserId,
        accountId: leg.from.accountId,
        categoryId: leg.from.categoryId,
        type: "settlement",
        title,
        amountMinor: leg.amountMinor,
        currency: "EUR",
        effectiveAt,
        householdId: opts.householdId,
        settlementId: settlement.id,
        settlementTransferId: transferId,
        voidedAt: leg.voidedAt ?? null,
      },
    });
    await prisma.transaction.create({
      data: {
        userId: leg.to.userId,
        createdByUserId: opts.actorUserId,
        updatedByUserId: opts.actorUserId,
        accountId: leg.to.accountId,
        categoryId: leg.to.categoryId,
        type: "settlement",
        title,
        amountMinor: leg.amountMinor,
        currency: "EUR",
        effectiveAt,
        householdId: opts.householdId,
        settlementId: settlement.id,
        settlementTransferId: transferId,
        voidedAt: leg.voidedAt ?? null,
      },
    });
  }

  return settlement;
}

describe.skipIf(!hasDb)("personal cashflow settlements", () => {
  it("shows received and paid nodes, keeps grocery 100, leftover -50", async () => {
    const { a, b, hh } = await twoMembers("cf1", "Flat");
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

    const overview = await getCashflowOverview(a.user.id, yearMonth);
    expect(nodeAmount(overview, "incomes", "Settlements received — Flat")).toBe("50");
    expect(nodeAmount(overview, "expenses", "Groceries")).toBe("100");
    expect(overview.incomes.some((n) => n.label.startsWith("Settlements paid"))).toBe(false);
    expect(overview.incomeTotalMinor).toBe("50");
    expect(overview.expenseTotalMinor).toBe("100");
    expect(overview.leftoverMinor).toBe("-50");
    expectLeftoverIdentity(overview);

    const payer = await getCashflowOverview(b.user.id, yearMonth);
    expect(nodeAmount(payer, "expenses", "Settlements paid — Flat")).toBe("50");
    expect(payer.incomes.some((n) => n.label.startsWith("Settlements received"))).toBe(false);
    expectLeftoverIdentity(payer);
  });

  it("does not net two households into one node", async () => {
    const a = await createTestUser("cf2a");
    const b = await createTestUser("cf2b");
    const c = await createTestUser("cf2c");
    userIds.push(a.user.id, b.user.id, c.user.id);

    const flat = await createHousehold(a.user.id, { name: "Flat", currency: "EUR" });
    const house = await createHousehold(a.user.id, { name: "House", currency: "EUR" });
    const inviteB = await createInvite(a.user.id, flat.id, b.user.email!);
    await acceptInvite(b.user.id, inviteB.id, equalShares([a.user.id, b.user.id]));
    const inviteC = await createInvite(a.user.id, house.id, c.user.email!);
    await acceptInvite(c.user.id, inviteC.id, equalShares([a.user.id, c.user.id]));

    const paidAt = new Date();
    const yearMonth = utcYearMonth(paidAt);
    const groceriesA = await createCategory(a.user.id, { name: "Groceries", kind: "expense" });
    const groceriesC = await createCategory(c.user.id, { name: "Groceries", kind: "expense" });

    await createTransaction(a.user.id, {
      type: "expense",
      title: "Groceries",
      amountMinor: "100",
      accountId: a.account.id,
      categoryId: groceriesA.id,
      effectiveAt: paidAt,
      householdId: flat.id,
    });
    await createTransaction(c.user.id, {
      type: "expense",
      title: "Groceries",
      amountMinor: "100",
      accountId: c.account.id,
      categoryId: groceriesC.id,
      effectiveAt: paidAt,
      householdId: house.id,
    });
    await settleHouseholdMonth(a.user.id, flat.id, yearMonth);
    await settleHouseholdMonth(a.user.id, house.id, yearMonth);

    const overview = await getCashflowOverview(a.user.id, yearMonth);
    expect(nodeAmount(overview, "incomes", "Settlements received — Flat")).toBe("50");
    expect(nodeAmount(overview, "expenses", "Settlements paid — House")).toBe("50");
    expect(nodeAmount(overview, "expenses", "Groceries")).toBe("100");
    expectLeftoverIdentity(overview);
  });

  it("shows same-household received and paid as two nodes", async () => {
    const { a, b, hh } = await twoMembers("cf3", "Flat");
    await insertSettlement({
      actorUserId: a.user.id,
      householdId: hh.id,
      yearMonth: "2026-07",
      transfers: [
        { from: party(b, "from"), to: party(a, "to"), amountMinor: 40n },
        { from: party(a, "from"), to: party(b, "to"), amountMinor: 30n },
      ],
    });

    const overview = await getCashflowOverview(a.user.id, "2026-07");
    expect(nodeAmount(overview, "incomes", "Settlements received — Flat")).toBe("40");
    expect(nodeAmount(overview, "expenses", "Settlements paid — Flat")).toBe("30");
    expect(overview.leftoverMinor).toBe("10");
    expectLeftoverIdentity(overview);
  });

  it("omits voided settlement rows after re-settle", async () => {
    const { a, hh } = await twoMembers("cf4", "Flat");
    const groceries = await createCategory(a.user.id, { name: "Groceries", kind: "expense" });
    const paidAt = new Date();
    const yearMonth = utcYearMonth(paidAt);
    const tx = await createTransaction(a.user.id, {
      type: "expense",
      title: "Groceries",
      amountMinor: "100",
      accountId: a.account.id,
      categoryId: groceries.id,
      effectiveAt: paidAt,
      householdId: hh.id,
    });
    await settleHouseholdMonth(a.user.id, hh.id, yearMonth);
    await updateTransaction(a.user.id, tx.id, { amountMinor: "200" });
    await settleHouseholdMonth(a.user.id, hh.id, yearMonth);

    const overview = await getCashflowOverview(a.user.id, yearMonth);
    expect(nodeAmount(overview, "incomes", "Settlements received — Flat")).toBe("100");
    expect(nodeAmount(overview, "expenses", "Groceries")).toBe("200");
    expect(overview.incomeTotalMinor).toBe("100");
    expectLeftoverIdentity(overview);
  });

  it("includes stale non-voided settlement rows", async () => {
    const { a, hh } = await twoMembers("cf5", "Flat");
    const groceries = await createCategory(a.user.id, { name: "Groceries", kind: "expense" });
    const paidAt = new Date();
    const yearMonth = utcYearMonth(paidAt);
    const tx = await createTransaction(a.user.id, {
      type: "expense",
      title: "Groceries",
      amountMinor: "100",
      accountId: a.account.id,
      categoryId: groceries.id,
      effectiveAt: paidAt,
      householdId: hh.id,
    });
    await settleHouseholdMonth(a.user.id, hh.id, yearMonth);
    await updateTransaction(a.user.id, tx.id, { title: "Groceries updated" });

    const overview = await getCashflowOverview(a.user.id, yearMonth);
    expect(nodeAmount(overview, "incomes", "Settlements received — Flat")).toBe("50");
    expectLeftoverIdentity(overview);
  });

  it("treats a settlement-only month as non-empty", async () => {
    const { a, b, hh } = await twoMembers("cf6", "Flat");
    await insertSettlement({
      actorUserId: a.user.id,
      householdId: hh.id,
      yearMonth: "2026-07",
      transfers: [{ from: party(b, "from"), to: party(a, "to"), amountMinor: 50n }],
    });

    const overview = await getCashflowOverview(a.user.id, "2026-07");
    expect(overview.incomes).toHaveLength(1);
    expect(overview.expenses).toHaveLength(0);
    expect(nodeAmount(overview, "incomes", "Settlements received — Flat")).toBe("50");
    expect(overview.incomeTotalMinor).toBe("50");
    expect(overview.leftoverMinor).toBe("50");
    expectLeftoverIdentity(overview);
  });

  it("has no settlement labels in a month without settlements", async () => {
    const a = await createTestUser("cf7");
    userIds.push(a.user.id);
    await createTransaction(a.user.id, {
      type: "income",
      title: "Salary",
      amountMinor: "300000",
      accountId: a.account.id,
      categoryId: a.incomeCat.id,
      effectiveAt: "2026-07-10T09:00:00.000Z",
    });

    const overview = await getCashflowOverview(a.user.id, "2026-07");
    expect(overview.incomes.every((n) => !n.label.startsWith("Settlements "))).toBe(true);
    expect(overview.expenses.every((n) => !n.label.startsWith("Settlements "))).toBe(true);
    expect(overview.incomeTotalMinor).toBe("300000");
    expect(overview.leftoverMinor).toBe("300000");
    expectLeftoverIdentity(overview);
  });

  it("still shows a 1 minor-unit settlement", async () => {
    const { a, hh } = await twoMembers("cf8", "Flat");
    const groceries = await createCategory(a.user.id, { name: "Groceries", kind: "expense" });
    const paidAt = new Date();
    const yearMonth = utcYearMonth(paidAt);
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Groceries",
      amountMinor: "2",
      accountId: a.account.id,
      categoryId: groceries.id,
      effectiveAt: paidAt,
      householdId: hh.id,
    });
    await settleHouseholdMonth(a.user.id, hh.id, yearMonth);

    const overview = await getCashflowOverview(a.user.id, yearMonth);
    expect(nodeAmount(overview, "incomes", "Settlements received — Flat")).toBe("1");
    expectLeftoverIdentity(overview);
  });

  it("does not change totals when an own-account transfer is in the same month", async () => {
    const { a, hh } = await twoMembers("cf9", "Flat");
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

    const before = await getCashflowOverview(a.user.id, yearMonth);
    const savings = await createAccount(a.user.id, { name: "Savings" });
    await createTransfer(a.user.id, {
      fromAccountId: a.account.id,
      toAccountId: savings.id,
      amountMinor: "9999",
      title: "Move",
      effectiveAt: paidAt,
    });

    const after = await getCashflowOverview(a.user.id, yearMonth);
    expect(after.incomeTotalMinor).toBe(before.incomeTotalMinor);
    expect(after.expenseTotalMinor).toBe(before.expenseTotalMinor);
    expect(after.leftoverMinor).toBe(before.leftoverMinor);
  });

  it("does not show a July settlement in the August overview", async () => {
    const { a, b, hh } = await twoMembers("cf10", "Flat");
    await insertSettlement({
      actorUserId: a.user.id,
      householdId: hh.id,
      yearMonth: "2026-07",
      transfers: [{ from: party(b, "from"), to: party(a, "to"), amountMinor: 50n }],
    });

    const july = await getCashflowOverview(a.user.id, "2026-07");
    expect(nodeAmount(july, "incomes", "Settlements received — Flat")).toBe("50");

    const august = await getCashflowOverview(a.user.id, "2026-08");
    expect(august.incomes).toHaveLength(0);
    expect(august.expenses).toHaveLength(0);
    expect(august.incomeTotalMinor).toBe("0");
    expect(august.expenseTotalMinor).toBe("0");
    expect(august.leftoverMinor).toBe("0");
  });

  it("does not include this user's amounts for another user", async () => {
    const { a, hh } = await twoMembers("cf11", "Flat");
    const stranger = await createTestUser("cf11s");
    userIds.push(stranger.user.id);
    const groceries = await createCategory(a.user.id, { name: "Groceries", kind: "expense" });
    const paidAt = new Date();
    const yearMonth = utcYearMonth(paidAt);
    await createTransaction(a.user.id, {
      type: "income",
      title: "Salary",
      amountMinor: "777",
      accountId: a.account.id,
      categoryId: a.incomeCat.id,
      effectiveAt: paidAt,
    });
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

    const other = await getCashflowOverview(stranger.user.id, yearMonth);
    expect(other.incomeTotalMinor).toBe("0");
    expect(other.expenseTotalMinor).toBe("0");
    expect(other.incomes).toHaveLength(0);
    expect(other.expenses).toHaveLength(0);
  });

  it("matches leftover / shortfall / break-even identity with settlements", async () => {
    const { a, b, hh } = await twoMembers("cf12", "Flat");
    await createTransaction(a.user.id, {
      type: "income",
      title: "Salary",
      amountMinor: "80",
      accountId: a.account.id,
      categoryId: a.incomeCat.id,
      effectiveAt: "2026-07-10T12:00:00.000Z",
    });
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Snack",
      amountMinor: "10",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: "2026-07-11T12:00:00.000Z",
    });
    await insertSettlement({
      actorUserId: a.user.id,
      householdId: hh.id,
      yearMonth: "2026-07",
      transfers: [
        { from: party(b, "from"), to: party(a, "to"), amountMinor: 20n },
        { from: party(a, "from"), to: party(b, "to"), amountMinor: 5n },
      ],
    });

    const leftoverMonth = await getCashflowOverview(a.user.id, "2026-07");
    expect(leftoverMonth.incomeTotalMinor).toBe("100");
    expect(leftoverMonth.expenseTotalMinor).toBe("15");
    expect(leftoverMonth.leftoverMinor).toBe("85");
    expectLeftoverIdentity(leftoverMonth);

    const { a: a2, b: b2, hh: hh2 } = await twoMembers("cf12b", "House");
    await createTransaction(a2.user.id, {
      type: "income",
      title: "Salary",
      amountMinor: "50",
      accountId: a2.account.id,
      categoryId: a2.incomeCat.id,
      effectiveAt: "2026-07-10T12:00:00.000Z",
    });
    await createTransaction(a2.user.id, {
      type: "expense",
      title: "Rent",
      amountMinor: "100",
      accountId: a2.account.id,
      categoryId: a2.expenseCat.id,
      effectiveAt: "2026-07-11T12:00:00.000Z",
    });
    await insertSettlement({
      actorUserId: a2.user.id,
      householdId: hh2.id,
      yearMonth: "2026-07",
      transfers: [{ from: party(b2, "from"), to: party(a2, "to"), amountMinor: 50n }],
    });

    const breakEven = await getCashflowOverview(a2.user.id, "2026-07");
    expect(breakEven.incomeTotalMinor).toBe("100");
    expect(breakEven.expenseTotalMinor).toBe("100");
    expect(breakEven.leftoverMinor).toBe("0");
    expectLeftoverIdentity(breakEven);
  });

  it("skips settlement rows with a missing transfer", async () => {
    const { a, b, hh } = await twoMembers("cf13", "Flat");
    await insertSettlement({
      actorUserId: a.user.id,
      householdId: hh.id,
      yearMonth: "2026-07",
      transfers: [
        {
          from: party(b, "from"),
          to: party(a, "to"),
          amountMinor: 50n,
          omitTransferOnTx: true,
        },
      ],
    });

    const overview = await getCashflowOverview(a.user.id, "2026-07");
    expect(overview.incomes).toHaveLength(0);
    expect(overview.incomeTotalMinor).toBe("0");
  });

  it("does not leak into the next UTC month after a live settle", async () => {
    const { a, hh } = await twoMembers("cf14", "Flat");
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

    const next = await getCashflowOverview(a.user.id, addUtcMonths(yearMonth, 1));
    expect(next.incomes.every((n) => !n.label.startsWith("Settlements "))).toBe(true);
    expect(next.expenses.every((n) => !n.label.startsWith("Settlements "))).toBe(true);
  });
});
