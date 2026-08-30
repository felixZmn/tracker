import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/src/server/db/prisma";
import { createTestUser, cleanupUser } from "./helpers";
import { createAccount } from "@/src/server/services/account-service";
import { createHousehold } from "@/src/server/services/household-service";
import { createInvite, acceptInvite, equalShares } from "@/src/server/services/invite-service";
import {
  createRecurringDefinition,
  deleteRecurringDefinition,
  listRecurringDefinitions,
  patchRecurringDefinition,
  runAllDueRecurring,
} from "@/src/server/services/recurring-service";

const hasDb = Boolean(process.env.DATABASE_URL);
const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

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

describe.skipIf(!hasDb)("recurring settings", () => {
  async function twoMemberHousehold(suffix: string) {
    const a = await createTestUser(`${suffix}-a`);
    const b = await createTestUser(`${suffix}-b`);
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, {
      name: `RS ${suffix}`,
      currency: "EUR",
    });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));
    return { a, b, hh };
  }

  it("create and patch reflect in list; past occurrence unchanged (SC-001, SC-002, CR-003)", async () => {
    const now = new Date();
    const u = await createTestUser("rs-create");
    userIds.push(u.user.id);

    const created = await createRecurringDefinition(u.user.id, {
      kind: "expense",
      title: "Original",
      amountMinor: "1000",
      accountId: u.account.id,
      categoryId: u.expenseCat.id,
      dayOfMonth: now.getUTCDate(),
    });
    await makeDue(created.id, now);
    await runAllDueRecurring(now);

    const occ = await prisma.recurringOccurrence.findUniqueOrThrow({
      where: {
        definitionId_yearMonth: { definitionId: created.id, yearMonth: yearMonth(now) },
      },
      include: { transaction: true },
    });
    const oldTxId = occ.transactionId;
    const oldAmount = occ.transaction.amountMinor;

    await patchRecurringDefinition(u.user.id, created.id, {
      title: "Updated title",
      amountMinor: "1234",
    });

    const list = await listRecurringDefinitions(u.user.id);
    const updated = list.find((d) => d.id === created.id);
    expect(updated?.title).toBe("Updated title");
    expect(updated?.amountMinor).toBe(1234n);

    const oldTx = await prisma.transaction.findUniqueOrThrow({ where: { id: oldTxId } });
    expect(oldTx.amountMinor).toBe(oldAmount);
    expect(oldTx.title).toBe("Original");

    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate()));
    await runAllDueRecurring(nextMonth);
    const nextOcc = await prisma.recurringOccurrence.findFirst({
      where: {
        definitionId: created.id,
        yearMonth: yearMonth(nextMonth),
      },
      include: { transaction: true },
    });
    expect(nextOcc?.transaction.amountMinor).toBe(1234n);
    expect(nextOcc?.transaction.title).toBe("Updated title");
  });

  it("household owner reassignment succeeds; unauthorized patch/pause/delete denied (SC-006)", async () => {
    const { a, b, hh } = await twoMemberHousehold("rs-authz");
    const now = new Date();
    const def = await createRecurringDefinition(a.user.id, {
      kind: "expense",
      title: "Shared bill",
      amountMinor: "500",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      dayOfMonth: 1,
      householdId: hh.id,
      ownerUserId: b.user.id,
    });

    const reassigned = await patchRecurringDefinition(a.user.id, def.id, {
      ownerUserId: a.user.id,
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
    });
    expect(reassigned.userId).toBe(a.user.id);

    const outsider = await createTestUser("rs-outsider");
    userIds.push(outsider.user.id);

    await expect(
      patchRecurringDefinition(outsider.user.id, def.id, { title: "Hack" }),
    ).rejects.toMatchObject({ code: "forbidden" });

    const beforePatch = await prisma.recurringDefinition.findUniqueOrThrow({
      where: { id: def.id },
    });

    await expect(
      patchRecurringDefinition(outsider.user.id, def.id, { active: false }),
    ).rejects.toMatchObject({ code: "forbidden" });

    await expect(deleteRecurringDefinition(outsider.user.id, def.id)).rejects.toMatchObject({
      code: "forbidden",
    });

    const afterDenied = await prisma.recurringDefinition.findUniqueOrThrow({
      where: { id: def.id },
    });
    expect(afterDenied.title).toBe(beforePatch.title);
    expect(afterDenied.active).toBe(beforePatch.active);
    expect(afterDenied.deletedAt).toBeNull();
  });

  it("rejects household scope change, archived links, keeps paused on edit", async () => {
    const { a, b, hh } = await twoMemberHousehold("rs-patch-guards");
    const def = await createRecurringDefinition(a.user.id, {
      kind: "expense",
      title: "Household rule",
      amountMinor: "300",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      dayOfMonth: 5,
      householdId: hh.id,
    });

    await expect(
      patchRecurringDefinition(a.user.id, def.id, { householdId: null }),
    ).rejects.toMatchObject({ code: "validation_error" });

    await prisma.account.update({
      where: { id: a.account.id },
      data: { archivedAt: new Date() },
    });

    await expect(
      patchRecurringDefinition(a.user.id, def.id, { accountId: a.account.id }),
    ).rejects.toMatchObject({
      code: "validation_error",
      message: expect.stringContaining("archived"),
    });

    await prisma.account.update({
      where: { id: a.account.id },
      data: { archivedAt: null },
    });

    await patchRecurringDefinition(a.user.id, def.id, { active: false });
    const paused = await patchRecurringDefinition(a.user.id, def.id, { title: "Still paused" });
    expect(paused.active).toBe(false);
    expect(paused.title).toBe("Still paused");
  });

  it("description round-trip and generation copy (FR-004)", async () => {
    const now = new Date();
    const u = await createTestUser("rs-desc");
    userIds.push(u.user.id);
    const longDesc = "x".repeat(2000);

    const def = await createRecurringDefinition(u.user.id, {
      kind: "expense",
      title: "With note",
      description: longDesc,
      amountMinor: "100",
      accountId: u.account.id,
      categoryId: u.expenseCat.id,
      dayOfMonth: now.getUTCDate(),
    });

    const listed = await listRecurringDefinitions(u.user.id);
    expect(listed.find((d) => d.id === def.id)?.description).toBe(longDesc);

    await patchRecurringDefinition(u.user.id, def.id, { description: null });
    const cleared = await listRecurringDefinitions(u.user.id);
    expect(cleared.find((d) => d.id === def.id)?.description).toBeNull();

    await makeDue(def.id, now);
    await runAllDueRecurring(now);

    const occ = await prisma.recurringOccurrence.findFirstOrThrow({
      where: { definitionId: def.id },
      include: { transaction: true },
    });
    expect(occ.transaction.description).toBeNull();

    await patchRecurringDefinition(u.user.id, def.id, { description: "Monthly note" });
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate()));
    await runAllDueRecurring(nextMonth);
    const nextOcc = await prisma.recurringOccurrence.findFirst({
      where: { definitionId: def.id, yearMonth: yearMonth(nextMonth) },
      include: { transaction: true },
    });
    expect(nextOcc?.transaction.description).toBe("Monthly note");
  });

  it("transfer create validation and cross-user account rejection (FR-011, SR-002)", async () => {
    const u = await createTestUser("rs-transfer-val");
    userIds.push(u.user.id);

    await expect(
      createRecurringDefinition(u.user.id, {
        kind: "transfer",
        title: "Same acct",
        amountMinor: "100",
        accountId: u.account.id,
        transferToAccountId: u.account.id,
        dayOfMonth: 1,
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    const other = await createTestUser("rs-transfer-other");
    userIds.push(other.user.id);

    await expect(
      createRecurringDefinition(u.user.id, {
        kind: "transfer",
        title: "Bad to",
        amountMinor: "100",
        accountId: u.account.id,
        transferToAccountId: other.account.id,
        dayOfMonth: 1,
      }),
    ).rejects.toMatchObject({ code: "not_found" });

    const savings = await createAccount(u.user.id, { name: "Savings" });
    await prisma.account.update({
      where: { id: savings.id },
      data: { currency: "USD" },
    });

    await expect(
      createRecurringDefinition(u.user.id, {
        kind: "transfer",
        title: "Cross currency",
        amountMinor: "100",
        accountId: u.account.id,
        transferToAccountId: savings.id,
        dayOfMonth: 1,
      }),
    ).rejects.toMatchObject({ code: "validation_error" });

    await prisma.account.update({
      where: { id: savings.id },
      data: { currency: "EUR" },
    });

    const valid = await createRecurringDefinition(u.user.id, {
      kind: "transfer",
      title: "Save monthly",
      amountMinor: "5000",
      accountId: u.account.id,
      transferToAccountId: savings.id,
      dayOfMonth: 1,
    });
    expect(valid.kind).toBe("transfer");
    expect(valid.transferToAccountId).toBe(savings.id);
  });

  it("patch transfer uses new values for future generation only (T035)", async () => {
    const now = new Date();
    const u = await createTestUser("rs-transfer-edit");
    userIds.push(u.user.id);
    const savings = await createAccount(u.user.id, { name: "Savings" });
    const vault = await createAccount(u.user.id, { name: "Vault" });

    const def = await createRecurringDefinition(u.user.id, {
      kind: "transfer",
      title: "Move money",
      amountMinor: "1000",
      accountId: u.account.id,
      transferToAccountId: savings.id,
      dayOfMonth: now.getUTCDate(),
    });
    await makeDue(def.id, now);
    await runAllDueRecurring(now);

    const firstOcc = await prisma.recurringOccurrence.findUniqueOrThrow({
      where: {
        definitionId_yearMonth: { definitionId: def.id, yearMonth: yearMonth(now) },
      },
      include: { transaction: true },
    });
    expect(firstOcc.transaction.amountMinor).toBe(1000n);
    expect(firstOcc.transaction.transferToAccountId).toBe(savings.id);

    await patchRecurringDefinition(u.user.id, def.id, {
      amountMinor: "2500",
      transferToAccountId: vault.id,
    });

    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate()));
    await makeDue(def.id, nextMonth);
    await runAllDueRecurring(nextMonth);

    const secondOcc = await prisma.recurringOccurrence.findFirstOrThrow({
      where: {
        definitionId: def.id,
        yearMonth: yearMonth(nextMonth),
      },
      include: { transaction: true },
    });
    expect(secondOcc.transaction.amountMinor).toBe(2500n);
    expect(secondOcc.transaction.transferToAccountId).toBe(vault.id);

    const firstTx = await prisma.transaction.findUniqueOrThrow({
      where: { id: firstOcc.transactionId },
    });
    expect(firstTx.amountMinor).toBe(1000n);
    expect(firstTx.transferToAccountId).toBe(savings.id);
  });
});
