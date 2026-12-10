import { afterEach, describe, expect, it } from "vitest";
import { createTestUser, cleanupUser } from "./helpers";
import {
  createHousehold,
  createSplitRatioVersion,
} from "@/src/server/services/household-service";
import { createInvite, acceptInvite, equalShares } from "@/src/server/services/invite-service";
import { createTransaction } from "@/src/server/services/transaction-service";
import { settleHouseholdMonth } from "@/src/server/services/settlement-service";
import { prisma } from "@/src/server/db/prisma";

const hasDb = Boolean(process.env.DATABASE_URL);
const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

describe.skipIf(!hasDb)("split immutability and settlement concurrency", () => {
  async function twoMemberHousehold() {
    const a = await createTestUser("si-a");
    const b = await createTestUser("si-b");
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, { name: "Flat", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));
    return { a, b, hh };
  }

  it("rejects split effectiveFrom inside a settled month", async () => {
    const { a, b, hh } = await twoMemberHousehold();
    const now = new Date();
    const yearMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Rent",
      amountMinor: "10000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: now.toISOString(),
      householdId: hh.id,
    });
    await settleHouseholdMonth(a.user.id, hh.id, yearMonth);

    const midMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 15, 12, 0, 0),
    );
    await expect(
      createSplitRatioVersion(
        a.user.id,
        hh.id,
        equalShares([a.user.id, b.user.id]),
        midMonth,
      ),
    ).rejects.toMatchObject({ code: "validation_error" });
  });

  it("allows re-settle after stale and keeps a single live settlement", async () => {
    const { a, b, hh } = await twoMemberHousehold();
    const now = new Date();
    const yearMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const tx = await createTransaction(a.user.id, {
      type: "expense",
      title: "Rent",
      amountMinor: "10000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: now.toISOString(),
      householdId: hh.id,
    });
    await settleHouseholdMonth(a.user.id, hh.id, yearMonth);
    await prisma.transaction.update({
      where: { id: tx.id },
      data: { amountMinor: 12000n },
    });
    await prisma.settlement.updateMany({
      where: { householdId: hh.id, yearMonth, status: "active" },
      data: { status: "stale" },
    });

    const again = await settleHouseholdMonth(b.user.id, hh.id, yearMonth);
    expect(again.status).toBe("active");
    const live = await prisma.settlement.count({
      where: { householdId: hh.id, yearMonth, status: { in: ["active", "stale"] } },
    });
    expect(live).toBe(1);
  });

  it("concurrent settle leaves exactly one live settlement", async () => {
    const { a, b, hh } = await twoMemberHousehold();
    const now = new Date();
    const yearMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Rent",
      amountMinor: "10000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: now.toISOString(),
      householdId: hh.id,
    });

    const results = await Promise.allSettled([
      settleHouseholdMonth(a.user.id, hh.id, yearMonth),
      settleHouseholdMonth(b.user.id, hh.id, yearMonth),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    expect(fulfilled.length).toBeGreaterThanOrEqual(1);
    const live = await prisma.settlement.count({
      where: { householdId: hh.id, yearMonth, status: { in: ["active", "stale"] } },
    });
    expect(live).toBe(1);
  });
});
