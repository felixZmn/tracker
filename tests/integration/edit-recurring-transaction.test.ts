import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/src/server/db/prisma";
import { serializeTransaction } from "@/src/server/api/serialize";
import { createAccount } from "@/src/server/services/account-service";
import { getBalancesOverview } from "@/src/server/services/balance-service";
import { getCashflowOverview } from "@/src/server/services/cashflow-service";
import { createCategory } from "@/src/server/services/category-service";
import { listHouseholdTransactions } from "@/src/server/services/household-cashflow-service";
import { createHousehold } from "@/src/server/services/household-service";
import { acceptInvite, createInvite, equalShares } from "@/src/server/services/invite-service";
import {
  createRecurringDefinition,
  deleteRecurringDefinition,
  runAllDueRecurring,
} from "@/src/server/services/recurring-service";
import { settleHouseholdMonth } from "@/src/server/services/settlement-service";
import {
  createTransaction,
  listTransactions,
  updateTransaction,
} from "@/src/server/services/transaction-service";
import { createTransfer } from "@/src/server/services/transfer-service";
import { createTestUser, cleanupUser } from "./helpers";

const hasDb = Boolean(process.env.DATABASE_URL);
const userIds: string[] = [];
const march = new Date(Date.UTC(2026, 2, 15));
const april = new Date(Date.UTC(2026, 3, 15));

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

function yearMonth(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function makeDue(definitionId: string, now: Date) {
  await prisma.recurringDefinition.update({
    where: { id: definitionId },
    data: {
      dayOfMonth: now.getUTCDate(),
      createdAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    },
  });
}

async function postRecurring(
  userId: string,
  input: Parameters<typeof createRecurringDefinition>[1],
  when: Date,
) {
  const definition = await createRecurringDefinition(userId, {
    ...input,
    dayOfMonth: when.getUTCDate(),
  });
  await makeDue(definition.id, when);
  await runAllDueRecurring(when);
  const occurrence = await prisma.recurringOccurrence.findUniqueOrThrow({
    where: {
      definitionId_yearMonth: { definitionId: definition.id, yearMonth: yearMonth(when) },
    },
    include: { transaction: true },
  });
  return { definition, occurrence, transaction: occurrence.transaction };
}

async function twoMemberHousehold(suffix: string) {
  const a = await createTestUser(`${suffix}-a`);
  const b = await createTestUser(`${suffix}-b`);
  userIds.push(a.user.id, b.user.id);
  const hh = await createHousehold(a.user.id, { name: `Edit ${suffix}`, currency: "EUR" });
  const invite = await createInvite(a.user.id, hh.id, b.user.email!);
  await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));
  return { a, b, hh };
}

function balanceOf(
  overview: Awaited<ReturnType<typeof getBalancesOverview>>,
  accountId: string,
) {
  const row = overview.accounts.find((account) => account.accountId === accountId);
  if (!row) throw new Error(`missing balance for ${accountId}`);
  return row;
}

describe.skipIf(!hasDb)("edit posted recurring transactions", () => {
  it("corrects one posted expense and leaves the rule and other months unchanged", async () => {
    const u = await createTestUser("edit-expense");
    userIds.push(u.user.id);
    const posted = await postRecurring(
      u.user.id,
      {
        kind: "expense",
        title: "Original",
        amountMinor: "100",
        dayOfMonth: 1,
        accountId: u.account.id,
        categoryId: u.expenseCat.id,
      },
      march,
    );
    await runAllDueRecurring(april);

    const marchRows = await listTransactions(u.user.id, "2026-03");
    const listed = marchRows.find((row) => row.id === posted.transaction.id);
    expect(listed).toBeTruthy();
    expect(serializeTransaction(listed!).fromRecurring).toBe(true);

    const updated = await updateTransaction(u.user.id, posted.transaction.id, {
      title: "Corrected",
      amountMinor: "80",
    });
    expect(updated.amountMinor).toBe(80n);
    expect(updated.title).toBe("Corrected");
    expect(updated.type).toBe("expense");
    expect(updated.currency).toBe("EUR");
    expect(updated.userId).toBe(u.user.id);
    expect(serializeTransaction(updated).fromRecurring).toBe(true);

    const cashflow = await getCashflowOverview(u.user.id, "2026-03");
    expect(cashflow.expenseTotalMinor).toBe("80");

    const definition = await prisma.recurringDefinition.findUniqueOrThrow({
      where: { id: posted.definition.id },
    });
    expect(definition.title).toBe("Original");
    expect(definition.amountMinor).toBe(100n);
    const occurrence = await prisma.recurringOccurrence.findUniqueOrThrow({
      where: {
        definitionId_yearMonth: {
          definitionId: posted.definition.id,
          yearMonth: "2026-03",
        },
      },
    });
    expect(occurrence.yearMonth).toBe("2026-03");
    expect(occurrence.transactionId).toBe(posted.transaction.id);

    const aprilOcc = await prisma.recurringOccurrence.findUniqueOrThrow({
      where: {
        definitionId_yearMonth: {
          definitionId: posted.definition.id,
          yearMonth: "2026-04",
        },
      },
      include: { transaction: true },
    });
    expect(aprilOcc.transaction.amountMinor).toBe(100n);
    expect(aprilOcc.transaction.title).toBe("Original");

    const hand = await createTransaction(u.user.id, {
      type: "expense",
      title: "Manual",
      amountMinor: "10",
      accountId: u.account.id,
      categoryId: u.expenseCat.id,
      effectiveAt: new Date("2026-03-18T12:00:00.000Z"),
    });
    const handRow = (await listTransactions(u.user.id, "2026-03")).find((row) => row.id === hand.id);
    expect(serializeTransaction(handRow!).fromRecurring).toBe(false);

    const described = await updateTransaction(u.user.id, posted.transaction.id, {
      description: "   ",
    });
    expect(described.description).toBeNull();

    await expect(
      updateTransaction(u.user.id, posted.transaction.id, { amountMinor: "0" }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      updateTransaction(u.user.id, posted.transaction.id, { title: "" }),
    ).rejects.toMatchObject({ code: "validation_error" });
    const afterInvalid = await prisma.transaction.findUniqueOrThrow({
      where: { id: posted.transaction.id },
    });
    expect(afterInvalid.amountMinor).toBe(80n);
    expect(afterInvalid.title).toBe("Corrected");

    await prisma.account.update({
      where: { id: u.account.id },
      data: { archivedAt: new Date() },
    });
    await expect(
      updateTransaction(u.user.id, posted.transaction.id, { accountId: u.account.id }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await prisma.account.update({
      where: { id: u.account.id },
      data: { archivedAt: null },
    });
    expect(
      (await prisma.transaction.findUniqueOrThrow({ where: { id: posted.transaction.id } }))
        .accountId,
    ).toBe(u.account.id);

    await prisma.category.update({
      where: { id: u.expenseCat.id },
      data: { archivedAt: new Date() },
    });
    await expect(
      updateTransaction(u.user.id, posted.transaction.id, { categoryId: u.expenseCat.id }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await prisma.category.update({
      where: { id: u.expenseCat.id },
      data: { archivedAt: null },
    });
    expect(
      (await prisma.transaction.findUniqueOrThrow({ where: { id: posted.transaction.id } }))
        .categoryId,
    ).toBe(u.expenseCat.id);

    await prisma.recurringDefinition.update({
      where: { id: posted.definition.id },
      data: { active: false },
    });
    await updateTransaction(u.user.id, posted.transaction.id, { title: "While paused" });
    await deleteRecurringDefinition(u.user.id, posted.definition.id);
    const afterDelete = await updateTransaction(u.user.id, posted.transaction.id, {
      title: "After rule delete",
    });
    expect(afterDelete.title).toBe("After rule delete");

    await prisma.transaction.update({
      where: { id: posted.transaction.id },
      data: { voidedAt: new Date() },
    });
    await expect(
      updateTransaction(u.user.id, posted.transaction.id, { title: "Nope" }),
    ).rejects.toMatchObject({ code: "not_found" });

    expect(await prisma.settlement.count({ where: { createdByUserId: u.user.id } })).toBe(0);
  });

  it("corrects a posted recurring income's category, account, description, and date", async () => {
    const u = await createTestUser("edit-income");
    userIds.push(u.user.id);
    const bonus = await createCategory(u.user.id, { name: "Bonus", kind: "income" });
    const wallet = await createAccount(u.user.id, { name: "Wallet" });
    const posted = await postRecurring(
      u.user.id,
      {
        kind: "income",
        title: "Salary",
        amountMinor: "100",
        dayOfMonth: 1,
        accountId: u.account.id,
        categoryId: u.incomeCat.id,
      },
      march,
    );

    const updated = await updateTransaction(u.user.id, posted.transaction.id, {
      categoryId: bonus.id,
      accountId: wallet.id,
      description: "Note",
      effectiveAt: "2026-03-20T12:00:00.000Z",
    });
    expect(updated.categoryId).toBe(bonus.id);
    expect(updated.accountId).toBe(wallet.id);
    expect(updated.description).toBe("Note");
    expect(updated.effectiveAt.toISOString()).toBe("2026-03-20T12:00:00.000Z");
    expect(updated.type).toBe("income");
    expect((await getCashflowOverview(u.user.id, "2026-03")).incomeTotalMinor).toBe("100");
  });

  it("corrects a household posting without changing owner or split", async () => {
    const { a, b, hh } = await twoMemberHousehold("edit-hh");
    const outsider = await createTestUser("edit-hh-out");
    userIds.push(outsider.user.id);
    const posted = await postRecurring(
      a.user.id,
      {
        kind: "expense",
        title: "Rent",
        amountMinor: "100",
        dayOfMonth: 1,
        accountId: a.account.id,
        categoryId: a.expenseCat.id,
        householdId: hh.id,
      },
      march,
    );
    await settleHouseholdMonth(a.user.id, hh.id, "2026-03");
    const before = await prisma.transaction.findUniqueOrThrow({
      where: { id: posted.transaction.id },
    });

    const updated = await updateTransaction(a.user.id, posted.transaction.id, {
      amountMinor: "80",
    });
    expect(updated.userId).toBe(a.user.id);
    expect(updated.amountMinor).toBe(80n);
    expect(updated.splitOverride).toEqual(before.splitOverride);
    const marchSettlement = await prisma.settlement.findFirstOrThrow({
      where: { householdId: hh.id, yearMonth: "2026-03", status: { in: ["active", "stale"] } },
    });
    expect(marchSettlement.status).toBe("stale");

    const householdRows = await listHouseholdTransactions(b.user.id, hh.id, "2026-03");
    const visible = householdRows.find((row) => row.id === posted.transaction.id);
    expect(serializeTransaction(visible!).fromRecurring).toBe(true);

    await updateTransaction(b.user.id, posted.transaction.id, { title: "Bea edit" });
    await expect(
      updateTransaction(outsider.user.id, posted.transaction.id, { amountMinor: "1" }),
    ).rejects.toMatchObject({ code: "forbidden" });
    const after = await prisma.transaction.findUniqueOrThrow({
      where: { id: posted.transaction.id },
    });
    expect(after.amountMinor).toBe(80n);
    expect(after.title).toBe("Bea edit");
  });

  it("corrects a posted recurring transfer and rejects invalid transfer edits", async () => {
    const u = await createTestUser("edit-xfer");
    const other = await createTestUser("edit-xfer-other");
    userIds.push(u.user.id, other.user.id);
    const savings = await createAccount(u.user.id, { name: "Savings" });
    const buffer = await createAccount(u.user.id, { name: "Buffer" });
    const posted = await postRecurring(
      u.user.id,
      {
        kind: "transfer",
        title: "Save",
        amountMinor: "50",
        dayOfMonth: 1,
        accountId: u.account.id,
        transferToAccountId: savings.id,
      },
      march,
    );
    const listed = (await listTransactions(u.user.id, "2026-03")).find(
      (row) => row.id === posted.transaction.id,
    );
    const serialized = serializeTransaction(listed!);
    expect(serialized.fromRecurring).toBe(true);
    expect(serialized.type).toBe("transfer");
    expect(serialized.householdId).toBeNull();

    const beforeBalances = await getBalancesOverview(u.user.id);
    const beforeCashflow = await getCashflowOverview(u.user.id, "2026-03");
    const updated = await updateTransaction(u.user.id, posted.transaction.id, {
      amountMinor: "30",
    });
    expect(updated.amountMinor).toBe(30n);
    const afterAmount = await getBalancesOverview(u.user.id);
    expect(balanceOf(afterAmount, u.account.id).currentBalanceMinor).toBe(
      balanceOf(beforeBalances, u.account.id).currentBalanceMinor + 20n,
    );
    expect(balanceOf(afterAmount, savings.id).currentBalanceMinor).toBe(
      balanceOf(beforeBalances, savings.id).currentBalanceMinor - 20n,
    );
    const afterCashflow = await getCashflowOverview(u.user.id, "2026-03");
    expect(afterCashflow.incomeTotalMinor).toBe(beforeCashflow.incomeTotalMinor);
    expect(afterCashflow.expenseTotalMinor).toBe(beforeCashflow.expenseTotalMinor);
    const definition = await prisma.recurringDefinition.findUniqueOrThrow({
      where: { id: posted.definition.id },
    });
    expect(definition.amountMinor).toBe(50n);
    expect(
      (
        await prisma.recurringOccurrence.findUniqueOrThrow({
          where: {
            definitionId_yearMonth: {
              definitionId: posted.definition.id,
              yearMonth: "2026-03",
            },
          },
        })
      ).yearMonth,
    ).toBe("2026-03");

    const beforeDest = await getBalancesOverview(u.user.id);
    await updateTransaction(u.user.id, posted.transaction.id, {
      transferToAccountId: buffer.id,
    });
    const afterDest = await getBalancesOverview(u.user.id);
    const savingsAfter = balanceOf(afterDest, savings.id);
    expect(savingsAfter.currentBalanceMinor).toBe(savingsAfter.openingBalanceMinor);
    expect(balanceOf(afterDest, buffer.id).currentBalanceMinor).toBe(
      balanceOf(beforeDest, buffer.id).currentBalanceMinor + 30n,
    );
    expect(balanceOf(afterDest, u.account.id).currentBalanceMinor).toBe(
      balanceOf(beforeDest, u.account.id).currentBalanceMinor,
    );

    const stable = await getBalancesOverview(u.user.id);
    await expect(
      updateTransaction(u.user.id, posted.transaction.id, {
        accountId: u.account.id,
        transferToAccountId: u.account.id,
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    await prisma.account.update({
      where: { id: buffer.id },
      data: { archivedAt: new Date() },
    });
    await expect(
      updateTransaction(u.user.id, posted.transaction.id, { transferToAccountId: buffer.id }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await prisma.account.update({ where: { id: buffer.id }, data: { archivedAt: null } });

    await expect(
      updateTransaction(u.user.id, posted.transaction.id, {
        transferToAccountId: other.account.id,
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    const dollar = await prisma.account.create({
      data: {
        userId: u.user.id,
        name: "Dollar",
        currency: "USD",
        openingBalanceMinor: 0n,
      },
    });
    await expect(
      updateTransaction(u.user.id, posted.transaction.id, { transferToAccountId: dollar.id }),
    ).rejects.toMatchObject({ code: "validation_error" });
    const afterRejects = await getBalancesOverview(u.user.id);
    expect(balanceOf(afterRejects, u.account.id).currentBalanceMinor).toBe(
      balanceOf(stable, u.account.id).currentBalanceMinor,
    );
    expect(balanceOf(afterRejects, buffer.id).currentBalanceMinor).toBe(
      balanceOf(stable, buffer.id).currentBalanceMinor,
    );

    await expect(
      updateTransaction(u.user.id, posted.transaction.id, { categoryId: u.expenseCat.id }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      updateTransaction(u.user.id, posted.transaction.id, { householdId: null }),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      updateTransaction(u.user.id, posted.transaction.id, { splitOverride: null }),
    ).rejects.toMatchObject({ code: "validation_error" });

    const expense = await postRecurring(
      u.user.id,
      {
        kind: "expense",
        title: "Bill",
        amountMinor: "15",
        dayOfMonth: 1,
        accountId: u.account.id,
        categoryId: u.expenseCat.id,
      },
      march,
    );
    await expect(
      updateTransaction(u.user.id, expense.transaction.id, { transferToAccountId: savings.id }),
    ).rejects.toMatchObject({ code: "validation_error" });
    expect(
      (await prisma.transaction.findUniqueOrThrow({ where: { id: expense.transaction.id } }))
        .transferToAccountId,
    ).toBeNull();

    await expect(
      updateTransaction(other.user.id, posted.transaction.id, { amountMinor: "10" }),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(
      (await prisma.transaction.findUniqueOrThrow({ where: { id: posted.transaction.id } }))
        .amountMinor,
    ).toBe(30n);

    const manual = await createTransfer(u.user.id, {
      fromAccountId: u.account.id,
      toAccountId: savings.id,
      amountMinor: "10",
      title: "Manual move",
      effectiveAt: new Date("2026-03-02T12:00:00.000Z"),
    });
    const manualRow = (await listTransactions(u.user.id, "2026-03")).find(
      (row) => row.id === manual.id,
    );
    expect(serializeTransaction(manualRow!).fromRecurring).toBe(false);
    const beforeManual = await getBalancesOverview(u.user.id);
    await expect(
      updateTransaction(u.user.id, manual.id, { amountMinor: "4" }),
    ).rejects.toMatchObject({
      code: "conflict",
      message: "Transfer transactions cannot be edited",
    });
    const afterManual = await getBalancesOverview(u.user.id);
    expect(balanceOf(afterManual, u.account.id).currentBalanceMinor).toBe(
      balanceOf(beforeManual, u.account.id).currentBalanceMinor,
    );
    expect(balanceOf(afterManual, savings.id).currentBalanceMinor).toBe(
      balanceOf(beforeManual, savings.id).currentBalanceMinor,
    );
  });

  it("keeps a correction after the next automatic posting", async () => {
    const u = await createTestUser("edit-next");
    userIds.push(u.user.id);
    const posted = await postRecurring(
      u.user.id,
      {
        kind: "expense",
        title: "Original",
        amountMinor: "100",
        dayOfMonth: 1,
        accountId: u.account.id,
        categoryId: u.expenseCat.id,
      },
      march,
    );
    await updateTransaction(u.user.id, posted.transaction.id, {
      title: "Corrected",
      amountMinor: "80",
    });
    await runAllDueRecurring(april);

    const marchTx = await prisma.transaction.findUniqueOrThrow({
      where: { id: posted.transaction.id },
    });
    expect(marchTx.amountMinor).toBe(80n);
    expect(marchTx.title).toBe("Corrected");
    expect(
      await prisma.recurringOccurrence.count({
        where: { definitionId: posted.definition.id, yearMonth: "2026-03" },
      }),
    ).toBe(1);
    const aprilOcc = await prisma.recurringOccurrence.findUniqueOrThrow({
      where: {
        definitionId_yearMonth: {
          definitionId: posted.definition.id,
          yearMonth: "2026-04",
        },
      },
      include: { transaction: true },
    });
    expect(aprilOcc.transaction.amountMinor).toBe(100n);
    expect(aprilOcc.transaction.title).toBe("Original");
  });

  it("moves a personal posting to April without reposting March", async () => {
    const u = await createTestUser("edit-move");
    userIds.push(u.user.id);
    const posted = await postRecurring(
      u.user.id,
      {
        kind: "expense",
        title: "Original",
        amountMinor: "100",
        dayOfMonth: 1,
        accountId: u.account.id,
        categoryId: u.expenseCat.id,
      },
      march,
    );
    await updateTransaction(u.user.id, posted.transaction.id, {
      effectiveAt: "2026-04-10T12:00:00.000Z",
    });
    const occurrence = await prisma.recurringOccurrence.findUniqueOrThrow({
      where: {
        definitionId_yearMonth: {
          definitionId: posted.definition.id,
          yearMonth: "2026-03",
        },
      },
    });
    expect(occurrence.yearMonth).toBe("2026-03");
    expect(occurrence.transactionId).toBe(posted.transaction.id);
    expect((await getCashflowOverview(u.user.id, "2026-03")).expenseTotalMinor).toBe("0");
    expect((await getCashflowOverview(u.user.id, "2026-04")).expenseTotalMinor).toBe("100");

    await runAllDueRecurring(april);
    expect(
      await prisma.recurringOccurrence.count({
        where: { definitionId: posted.definition.id, yearMonth: "2026-03" },
      }),
    ).toBe(1);
    const aprilOcc = await prisma.recurringOccurrence.findUniqueOrThrow({
      where: {
        definitionId_yearMonth: {
          definitionId: posted.definition.id,
          yearMonth: "2026-04",
        },
      },
      include: { transaction: true },
    });
    expect(aprilOcc.transactionId).not.toBe(posted.transaction.id);
    expect(aprilOcc.transaction.amountMinor).toBe(100n);
    expect((await getCashflowOverview(u.user.id, "2026-04")).expenseTotalMinor).toBe("200");
    expect((await getCashflowOverview(u.user.id, "2026-03")).expenseTotalMinor).toBe("0");
  });

  it("marks both settled household months stale when the posting date moves", async () => {
    const { a, hh } = await twoMemberHousehold("edit-move-hh");
    const posted = await postRecurring(
      a.user.id,
      {
        kind: "expense",
        title: "Rent",
        amountMinor: "100",
        dayOfMonth: 1,
        accountId: a.account.id,
        categoryId: a.expenseCat.id,
        householdId: hh.id,
      },
      march,
    );
    await createTransaction(a.user.id, {
      type: "expense",
      title: "April bill",
      amountMinor: "40",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date("2026-04-05T12:00:00.000Z"),
      householdId: hh.id,
    });
    await settleHouseholdMonth(a.user.id, hh.id, "2026-03");
    await settleHouseholdMonth(a.user.id, hh.id, "2026-04");

    await updateTransaction(a.user.id, posted.transaction.id, {
      effectiveAt: "2026-04-10T12:00:00.000Z",
    });
    const occurrence = await prisma.recurringOccurrence.findUniqueOrThrow({
      where: {
        definitionId_yearMonth: {
          definitionId: posted.definition.id,
          yearMonth: "2026-03",
        },
      },
    });
    expect(occurrence.yearMonth).toBe("2026-03");
    for (const month of ["2026-03", "2026-04"]) {
      const settlement = await prisma.settlement.findFirstOrThrow({
        where: { householdId: hh.id, yearMonth: month, status: { in: ["active", "stale"] } },
      });
      expect(settlement.status).toBe("stale");
    }
  });
});
