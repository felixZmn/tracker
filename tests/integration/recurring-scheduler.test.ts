import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/src/server/db/prisma";
import { createTestUser, cleanupUser } from "./helpers";
import { createHousehold } from "@/src/server/services/household-service";
import { createInvite, acceptInvite, equalShares } from "@/src/server/services/invite-service";
import {
  createRecurringDefinition,
  listRecurringDefinitions,
  runAllDueRecurring,
} from "@/src/server/services/recurring-service";
import { getBalancesOverview } from "@/src/server/services/balance-service";
import { getSettlement, settleHouseholdMonth } from "@/src/server/services/settlement-service";
import { createTransaction } from "@/src/server/services/transaction-service";
import { POST as postRunAll } from "@/app/api/internal/recurring/run-all/route";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const hasDb = Boolean(process.env.DATABASE_URL);
const userIds: string[] = [];
const SCHEDULER_TEST_SECRET = "test-scheduler-secret";

async function makeDue(definitionId: string, now: Date) {
  await prisma.recurringDefinition.update({
    where: { id: definitionId },
    data: {
      dayOfMonth: now.getUTCDate(),
      createdAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    },
  });
}

function yearMonth(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

describe.skipIf(!hasDb)("recurring scheduler", () => {
  beforeEach(() => {
    process.env.SCHEDULER_SECRET = SCHEDULER_TEST_SECRET;
  });

  it("runAllDueRecurring creates due txs for two users once with exact amounts (SC-001, SC-002, SC-005, SR-003)", async () => {
    const now = new Date();
    const a = await createTestUser("sched-a");
    const b = await createTestUser("sched-b");
    userIds.push(a.user.id, b.user.id);

    const defA = await createRecurringDefinition(a.user.id, {
      kind: "expense",
      title: "A rent",
      amountMinor: "1500",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      dayOfMonth: 1,
    });
    const defB = await createRecurringDefinition(b.user.id, {
      kind: "expense",
      title: "B rent",
      amountMinor: "2200",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      dayOfMonth: 1,
    });
    await makeDue(defA.id, now);
    await makeDue(defB.id, now);

    expect(await runAllDueRecurring(now)).toMatchObject({
      createdCount: expect.any(Number),
    });
    expect(
      await prisma.recurringOccurrence.count({
        where: { definitionId: { in: [defA.id, defB.id] } },
      }),
    ).toBe(2);

    await runAllDueRecurring(now);
    expect(
      await prisma.recurringOccurrence.count({
        where: { definitionId: { in: [defA.id, defB.id] } },
      }),
    ).toBe(2);

    const occA = await prisma.recurringOccurrence.findUniqueOrThrow({
      where: {
        definitionId_yearMonth: { definitionId: defA.id, yearMonth: yearMonth(now) },
      },
      include: { transaction: true },
    });
    expect(occA.transaction.amountMinor).toBe(1500n);

    const aList = await listRecurringDefinitions(a.user.id);
    expect(aList.some((d) => d.id === defB.id)).toBe(false);
    expect(aList.every((d) => d.userId === a.user.id || d.householdId !== null)).toBe(true);
  });

  it("skips disabled/deleted, limits lookback, FR-025 activate skip, SC-003 catch-up", async () => {
    const now = new Date(Date.UTC(2026, 5, 15)); // 2026-06-15
    const u = await createTestUser("sched-catchup");
    userIds.push(u.user.id);

    const active = await createRecurringDefinition(u.user.id, {
      kind: "expense",
      title: "Active",
      amountMinor: "100",
      accountId: u.account.id,
      categoryId: u.expenseCat.id,
      dayOfMonth: 10,
    });
    await prisma.recurringDefinition.update({
      where: { id: active.id },
      data: {
        createdAt: new Date(Date.UTC(2026, 3, 1)),
        dayOfMonth: 10,
      },
    });

    const disabled = await createRecurringDefinition(u.user.id, {
      kind: "expense",
      title: "Disabled",
      amountMinor: "100",
      accountId: u.account.id,
      categoryId: u.expenseCat.id,
      dayOfMonth: 10,
      active: false,
    });
    await makeDue(disabled.id, now);

    const deleted = await createRecurringDefinition(u.user.id, {
      kind: "expense",
      title: "Deleted",
      amountMinor: "100",
      accountId: u.account.id,
      categoryId: u.expenseCat.id,
      dayOfMonth: 10,
    });
    await prisma.recurringDefinition.update({
      where: { id: deleted.id },
      data: { deletedAt: new Date(), active: false },
    });

    // FR-025: activated today after occurrence day (10th) passed in June
    const lateActivate = await createRecurringDefinition(u.user.id, {
      kind: "expense",
      title: "Late",
      amountMinor: "100",
      accountId: u.account.id,
      categoryId: u.expenseCat.id,
      dayOfMonth: 1,
    });
    await prisma.recurringDefinition.update({
      where: { id: lateActivate.id },
      data: { createdAt: new Date(Date.UTC(2026, 5, 14)) },
    });

    const oldMonth = await createRecurringDefinition(u.user.id, {
      kind: "expense",
      title: "Too old",
      amountMinor: "100",
      accountId: u.account.id,
      categoryId: u.expenseCat.id,
      dayOfMonth: 10,
    });
    await prisma.recurringDefinition.update({
      where: { id: oldMonth.id },
      data: { createdAt: new Date(Date.UTC(2026, 2, 1)) },
    });

    const result = await runAllDueRecurring(now);
    expect(result.createdCount).toBeGreaterThanOrEqual(1);

    expect(
      await prisma.recurringOccurrence.findUnique({
        where: {
          definitionId_yearMonth: { definitionId: active.id, yearMonth: "2026-06" },
        },
      }),
    ).not.toBeNull();
    expect(
      await prisma.recurringOccurrence.findUnique({
        where: {
          definitionId_yearMonth: { definitionId: disabled.id, yearMonth: "2026-06" },
        },
      }),
    ).toBeNull();
    expect(
      await prisma.recurringOccurrence.findUnique({
        where: {
          definitionId_yearMonth: { definitionId: lateActivate.id, yearMonth: "2026-06" },
        },
      }),
    ).toBeNull();
    expect(
      await prisma.recurringOccurrence.findUnique({
        where: {
          definitionId_yearMonth: { definitionId: oldMonth.id, yearMonth: "2026-04" },
        },
      }),
    ).toBeNull();

    const mayRun = await runAllDueRecurring(new Date(Date.UTC(2026, 4, 20)));
    expect(mayRun.createdCount).toBeGreaterThanOrEqual(1);
    expect(
      await prisma.recurringOccurrence.findUnique({
        where: {
          definitionId_yearMonth: { definitionId: active.id, yearMonth: "2026-05" },
        },
      }),
    ).not.toBeNull();
  });

  it("household recurring generates without owner login", async () => {
    const a = await createTestUser("sched-hh-a");
    const b = await createTestUser("sched-hh-b");
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, { name: "Sched HH", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));

    const now = new Date();
    const def = await createRecurringDefinition(a.user.id, {
      kind: "expense",
      title: "HH utilities",
      amountMinor: "900",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      dayOfMonth: 1,
      householdId: hh.id,
      ownerUserId: b.user.id,
    });
    await makeDue(def.id, now);

    expect((await runAllDueRecurring(now)).createdCount).toBe(1);
  });

  it("archived account sets generationWarning and clears after fix (FR-011, SC-007)", async () => {
    const now = new Date();
    const a = await createTestUser("sched-arch-a");
    const b = await createTestUser("sched-arch-b");
    userIds.push(a.user.id, b.user.id);

    const defA = await createRecurringDefinition(a.user.id, {
      kind: "expense",
      title: "A bill",
      amountMinor: "500",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      dayOfMonth: 1,
    });
    await makeDue(defA.id, now);

    await prisma.account.update({
      where: { id: a.account.id },
      data: { archivedAt: new Date() },
    });

    const defB = await createRecurringDefinition(b.user.id, {
      kind: "expense",
      title: "B bill",
      amountMinor: "700",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      dayOfMonth: 1,
    });
    await makeDue(defB.id, now);

    const result = await runAllDueRecurring(now);
    expect(result.createdCount).toBe(1);
    expect(result.warningCount).toBe(1);

    const warned = await prisma.recurringDefinition.findUniqueOrThrow({
      where: { id: defA.id },
    });
    expect(warned.generationWarning).toContain("archived");

    await prisma.account.update({
      where: { id: a.account.id },
      data: { archivedAt: null },
    });
    expect((await runAllDueRecurring(now)).createdCount).toBe(1);
    const cleared = await prisma.recurringDefinition.findUniqueOrThrow({
      where: { id: defA.id },
    });
    expect(cleared.generationWarning).toBeNull();
  });

  it("marks household settlement stale after generation (FR-010)", async () => {
    const a = await createTestUser("sched-settle-a");
    const b = await createTestUser("sched-settle-b");
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, { name: "Settle HH", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));

    const now = new Date();
    const ym = yearMonth(now);
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Seed HH expense",
      amountMinor: "500",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: now,
      householdId: hh.id,
    });
    await settleHouseholdMonth(a.user.id, hh.id, ym);
    expect((await getSettlement(a.user.id, hh.id, ym)).status).toBe("active");

    const def = await createRecurringDefinition(a.user.id, {
      kind: "expense",
      title: "HH bill",
      amountMinor: "800",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      dayOfMonth: 1,
      householdId: hh.id,
    });
    await makeDue(def.id, now);

    await runAllDueRecurring(now);
    expect((await getSettlement(a.user.id, hh.id, ym)).status).toBe("stale");
  });

  it("updates account balance per FR-021 (CR-002)", async () => {
    const now = new Date();
    const u = await createTestUser("sched-bal");
    userIds.push(u.user.id);

    const before =
      (await getBalancesOverview(u.user.id)).accounts.find((a) => a.accountId === u.account.id)
        ?.currentBalanceMinor ?? 0n;

    const def = await createRecurringDefinition(u.user.id, {
      kind: "expense",
      title: "Bill",
      amountMinor: "4321",
      accountId: u.account.id,
      categoryId: u.expenseCat.id,
      dayOfMonth: 1,
    });
    await makeDue(def.id, now);
    await runAllDueRecurring(now);

    const after =
      (await getBalancesOverview(u.user.id)).accounts.find((a) => a.accountId === u.account.id)
        ?.currentBalanceMinor ?? 0n;
    expect(after).toBe(before - 4321n);
  });

  it("internal route auth and parallel idempotency (SC-006, SC-002)", async () => {
    const now = new Date();
    const u = await createTestUser("sched-route");
    userIds.push(u.user.id);
    const def = await createRecurringDefinition(u.user.id, {
      kind: "expense",
      title: "Route bill",
      amountMinor: "100",
      accountId: u.account.id,
      categoryId: u.expenseCat.id,
      dayOfMonth: 1,
    });
    await makeDue(def.id, now);

    const unauthorized = await postRunAll(new Request("http://localhost/api/internal/recurring/run-all", { method: "POST" }));
    expect(unauthorized.status).toBe(401);

    const authorized = await postRunAll(
      new Request("http://localhost/api/internal/recurring/run-all", {
        method: "POST",
        headers: { Authorization: `Bearer ${SCHEDULER_TEST_SECRET}` },
      }),
    );
    expect(authorized.status).toBe(200);
    expect(await authorized.json()).toMatchObject({ createdCount: 1 });

    await makeDue(def.id, now);
    await prisma.recurringOccurrence.deleteMany({ where: { definitionId: def.id } });
    await prisma.transaction.deleteMany({
      where: { userId: u.user.id, title: "Route bill" },
    });

    const [r1, r2] = await Promise.all([
      postRunAll(
        new Request("http://localhost/api/internal/recurring/run-all", {
          method: "POST",
          headers: { Authorization: `Bearer ${SCHEDULER_TEST_SECRET}` },
        }),
      ),
      postRunAll(
        new Request("http://localhost/api/internal/recurring/run-all", {
          method: "POST",
          headers: { Authorization: `Bearer ${SCHEDULER_TEST_SECRET}` },
        }),
      ),
    ]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    const occurrences = await prisma.recurringOccurrence.count({
      where: { definitionId: def.id, yearMonth: yearMonth(now) },
    });
    expect(occurrences).toBe(1);
  });

  it("dashboard loaders do not generate occurrences (FR-007, SC-004)", async () => {
    const now = new Date();
    const u = await createTestUser("sched-dash");
    userIds.push(u.user.id);
    const def = await createRecurringDefinition(u.user.id, {
      kind: "expense",
      title: "Dash bill",
      amountMinor: "100",
      accountId: u.account.id,
      categoryId: u.expenseCat.id,
      dayOfMonth: 1,
    });
    await makeDue(def.id, now);

    await listRecurringDefinitions(u.user.id);
    await getBalancesOverview(u.user.id);

    expect(
      await prisma.recurringOccurrence.count({
        where: { definitionId: def.id },
      }),
    ).toBe(0);
  });

  it("recurring settings list does not generate (US3 scenario 3)", async () => {
    const now = new Date();
    const u = await createTestUser("sched-settings");
    userIds.push(u.user.id);
    const def = await createRecurringDefinition(u.user.id, {
      kind: "expense",
      title: "Settings bill",
      amountMinor: "100",
      accountId: u.account.id,
      categoryId: u.expenseCat.id,
      dayOfMonth: 1,
    });
    await makeDue(def.id, now);

    await listRecurringDefinitions(u.user.id);
    expect(
      await prisma.recurringOccurrence.count({
        where: { definitionId: def.id },
      }),
    ).toBe(0);
  });

  it("user run-due endpoint is removed (FR-008)", () => {
    expect(
      existsSync(resolve("app/api/v1/recurring/run-due/route.ts")),
    ).toBe(false);
  });

  it("generates due transfer with exact balances and excludes from cashflow (CR-001, FR-010)", async () => {
    const now = new Date();
    const u = await createTestUser("sched-transfer");
    userIds.push(u.user.id);
    const { createAccount } = await import("@/src/server/services/account-service");
    const { getCashflowOverview } = await import("@/src/server/services/cashflow-service");
    const savings = await createAccount(u.user.id, { name: "Savings" });

    const before = await getBalancesOverview(u.user.id);
    const checkingBefore =
      before.accounts.find((a) => a.accountId === u.account.id)?.currentBalanceMinor ?? 0n;
    const savingsBefore =
      before.accounts.find((a) => a.accountId === savings.id)?.currentBalanceMinor ?? 0n;

    const def = await createRecurringDefinition(u.user.id, {
      kind: "transfer",
      title: "To savings",
      amountMinor: "750",
      accountId: u.account.id,
      transferToAccountId: savings.id,
      dayOfMonth: 1,
    });
    await makeDue(def.id, now);
    await runAllDueRecurring(now);

    const occ = await prisma.recurringOccurrence.findFirstOrThrow({
      where: { definitionId: def.id },
      include: { transaction: true },
    });
    expect(occ.transaction.type).toBe("transfer");
    expect(occ.transaction.amountMinor).toBe(750n);
    expect(occ.transaction.transferToAccountId).toBe(savings.id);

    const after = await getBalancesOverview(u.user.id);
    const checkingAfter =
      after.accounts.find((a) => a.accountId === u.account.id)?.currentBalanceMinor ?? 0n;
    const savingsAfter =
      after.accounts.find((a) => a.accountId === savings.id)?.currentBalanceMinor ?? 0n;
    expect(checkingAfter - checkingBefore).toBe(-750n);
    expect(savingsAfter - savingsBefore).toBe(750n);
    expect(after.totalBalanceMinor).toBe(before.totalBalanceMinor);

    const ym = yearMonth(now);
    const cashflow = await getCashflowOverview(u.user.id, ym);
    expect(cashflow.incomeTotalMinor).toBe("0");
    expect(cashflow.expenseTotalMinor).toBe("0");
  });

  it("transfer skips archived account, paused, and deleted definitions (FR-012)", async () => {
    const now = new Date();
    const u = await createTestUser("sched-transfer-skip");
    userIds.push(u.user.id);
    const { createAccount } = await import("@/src/server/services/account-service");
    const savings = await createAccount(u.user.id, { name: "Savings" });

    const archivedTo = await createRecurringDefinition(u.user.id, {
      kind: "transfer",
      title: "Archived dest",
      amountMinor: "100",
      accountId: u.account.id,
      transferToAccountId: savings.id,
      dayOfMonth: 1,
    });
    await prisma.account.update({
      where: { id: savings.id },
      data: { archivedAt: new Date() },
    });
    await makeDue(archivedTo.id, now);
    await runAllDueRecurring(now);
    const archivedDef = await prisma.recurringDefinition.findUniqueOrThrow({
      where: { id: archivedTo.id },
    });
    expect(archivedDef.generationWarning).toBeTruthy();
    expect(
      await prisma.recurringOccurrence.count({ where: { definitionId: archivedTo.id } }),
    ).toBe(0);

    await prisma.account.update({
      where: { id: savings.id },
      data: { archivedAt: null },
    });

    const paused = await createRecurringDefinition(u.user.id, {
      kind: "transfer",
      title: "Paused xfer",
      amountMinor: "100",
      accountId: u.account.id,
      transferToAccountId: savings.id,
      dayOfMonth: 1,
      active: false,
    });
    await makeDue(paused.id, now);
    await runAllDueRecurring(now);
    expect(
      await prisma.recurringOccurrence.count({ where: { definitionId: paused.id } }),
    ).toBe(0);

    const deleted = await createRecurringDefinition(u.user.id, {
      kind: "transfer",
      title: "Deleted xfer",
      amountMinor: "100",
      accountId: u.account.id,
      transferToAccountId: savings.id,
      dayOfMonth: 1,
    });
    await makeDue(deleted.id, now);
    await prisma.recurringDefinition.update({
      where: { id: deleted.id },
      data: { deletedAt: new Date(), active: false },
    });
    await runAllDueRecurring(now);
    expect(
      await prisma.recurringOccurrence.count({ where: { definitionId: deleted.id } }),
    ).toBe(0);
  });
});
