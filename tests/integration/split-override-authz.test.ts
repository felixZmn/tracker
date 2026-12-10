import { afterEach, describe, expect, it } from "vitest";
import { createTestUser, cleanupUser } from "./helpers";
import { createHousehold } from "@/src/server/services/household-service";
import {
  createInvite,
  acceptInvite,
  equalShares,
  serializeInvite,
} from "@/src/server/services/invite-service";
import {
  createTransaction,
  updateTransaction,
} from "@/src/server/services/transaction-service";
import { settleHouseholdMonth } from "@/src/server/services/settlement-service";
import { getWhoOwesWhom } from "@/src/server/services/who-owes-service";
import { createRecurringDefinition } from "@/src/server/services/recurring-service";
import { prisma } from "@/src/server/db/prisma";
import { ServiceError } from "@/src/server/api/service-error";

const hasDb = Boolean(process.env.DATABASE_URL);
const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

describe.skipIf(!hasDb)("F-01 splitOverride must name only active members", () => {
  async function setup() {
    const a = await createTestUser("so-a");
    const b = await createTestUser("so-b");
    const victim = await createTestUser("so-v");
    userIds.push(a.user.id, b.user.id, victim.user.id);
    const hh = await createHousehold(a.user.id, { name: "Flat", currency: "EUR" });
    const inv = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, inv.id, equalShares([a.user.id, b.user.id]));
    const base = {
      type: "expense" as const,
      title: "x",
      amountMinor: "500000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: new Date().toISOString(),
      householdId: hh.id,
    };
    return { a, b, victim, hh, base };
  }

  it("create rejects outsider in splitOverride", async () => {
    const { a, victim, base } = await setup();
    await expect(
      createTransaction(a.user.id, {
        ...base,
        splitOverride: [
          { userId: a.user.id, shareBps: 0 },
          { userId: victim.user.id, shareBps: 10000 },
        ],
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
  });

  it("create rejects unknown user id in splitOverride", async () => {
    const { a, base } = await setup();
    await expect(
      createTransaction(a.user.id, {
        ...base,
        splitOverride: [
          { userId: a.user.id, shareBps: 5000 },
          { userId: "does-not-exist", shareBps: 5000 },
        ],
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
  });

  it("create rejects duplicate users in splitOverride", async () => {
    const { a, base } = await setup();
    await expect(
      createTransaction(a.user.id, {
        ...base,
        splitOverride: [
          { userId: a.user.id, shareBps: 5000 },
          { userId: a.user.id, shareBps: 5000 },
        ],
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
  });

  it("create rejects negative shareBps", async () => {
    const { a, b, base } = await setup();
    await expect(
      createTransaction(a.user.id, {
        ...base,
        splitOverride: [
          { userId: a.user.id, shareBps: 15000 },
          { userId: b.user.id, shareBps: -5000 },
        ],
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
  });

  it("update rejects outsider override and leaves row unchanged", async () => {
    const { a, victim, base } = await setup();
    const tx = await createTransaction(a.user.id, base);
    await expect(
      updateTransaction(a.user.id, tx.id, {
        splitOverride: [
          { userId: a.user.id, shareBps: 0 },
          { userId: victim.user.id, shareBps: 10000 },
        ],
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    expect(
      (await prisma.transaction.findUniqueOrThrow({ where: { id: tx.id } })).splitOverride,
    ).toBeNull();
  });

  it("recurring create rejects outsider override", async () => {
    const { a, victim, hh } = await setup();
    await expect(
      createRecurringDefinition(a.user.id, {
        kind: "expense",
        title: "Rent",
        amountMinor: "10000",
        accountId: a.account.id,
        categoryId: a.expenseCat.id,
        dayOfMonth: 1,
        householdId: hh.id,
        splitOverride: [
          { userId: a.user.id, shareBps: 0 },
          { userId: victim.user.id, shareBps: 10000 },
        ],
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
  });

  it("settle never writes into a non-member ledger even if bad JSON pre-exists", async () => {
    const { a, victim, hh, base } = await setup();
    const tx = await createTransaction(a.user.id, base);
    await prisma.transaction.update({
      where: { id: tx.id },
      data: {
        splitOverride: [
          { userId: a.user.id, shareBps: 0 },
          { userId: victim.user.id, shareBps: 10000 },
        ],
      },
    });
    const before = await prisma.transaction.count({ where: { userId: victim.user.id } });
    const yearMonth = new Date().toISOString().slice(0, 7);
    await expect(settleHouseholdMonth(a.user.id, hh.id, yearMonth)).rejects.toBeInstanceOf(
      ServiceError,
    );
    expect(await prisma.transaction.count({ where: { userId: victim.user.id } })).toBe(before);
  });

  it("who-owes fails closed on non-member override instead of labeling them", async () => {
    const { a, victim, hh, base } = await setup();
    const tx = await createTransaction(a.user.id, base);
    await prisma.transaction.update({
      where: { id: tx.id },
      data: {
        splitOverride: [
          { userId: a.user.id, shareBps: 0 },
          { userId: victim.user.id, shareBps: 10000 },
        ],
      },
    });
    const yearMonth = new Date().toISOString().slice(0, 7);
    await expect(getWhoOwesWhom(a.user.id, hh.id, yearMonth)).rejects.toMatchObject({
      code: "validation_error",
    });
  });

  it("invite response does not disclose inviteeUserId", async () => {
    const { a, victim, hh } = await setup();
    const inv = await createInvite(a.user.id, hh.id, victim.user.email!);
    const serialized = serializeInvite(
      await prisma.householdInvite.findUniqueOrThrow({ where: { id: inv.id } }),
    );
    expect(serialized).not.toHaveProperty("inviteeUserId");
    expect(JSON.stringify(serialized)).not.toContain(victim.user.id);
  });
});
