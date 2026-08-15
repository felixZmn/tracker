import { afterEach, describe, expect, it } from "vitest";
import { cleanupUser, createTestUser } from "./helpers";
import {
  createHousehold,
  getHouseholdForMember,
} from "@/src/server/services/household-service";
import { acceptInvite, createInvite, equalShares } from "@/src/server/services/invite-service";
import { createCategory } from "@/src/server/services/category-service";
import { createTransaction } from "@/src/server/services/transaction-service";
import { settleHouseholdMonth } from "@/src/server/services/settlement-service";
import { getHouseholdCashflowOverview } from "@/src/server/services/household-cashflow-service";
import { getHouseholdCategoryTrends } from "@/src/server/services/household-cashflow-service";

const hasDb = !!process.env.DATABASE_URL;
const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

function seriesTotal(
  overview: Awaited<ReturnType<typeof getHouseholdCategoryTrends>>,
  label: string,
  yearMonth: string,
): bigint | undefined {
  return overview.categories
    .find((c) => c.label === label)
    ?.months.find((m) => m.yearMonth === yearMonth)?.expenseTotalMinor;
}

describe.skipIf(!hasDb)("household category trends", () => {
  it("merges Rent by name across members and matches the household Sankey", async () => {
    const a = await createTestUser("hct1a");
    const b = await createTestUser("hct1b");
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, { name: "Flat", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));

    const rentA = await createCategory(a.user.id, { name: "Rent", kind: "expense" });
    const rentB = await createCategory(b.user.id, { name: "Rent", kind: "expense" });
    const paidAt = new Date("2026-08-12T12:00:00.000Z");
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Rent A",
      amountMinor: "60",
      accountId: a.account.id,
      categoryId: rentA.id,
      effectiveAt: paidAt,
      householdId: hh.id,
    });
    await createTransaction(b.user.id, {
      type: "expense",
      title: "Rent B",
      amountMinor: "40",
      accountId: b.account.id,
      categoryId: rentB.id,
      effectiveAt: paidAt,
      householdId: hh.id,
    });
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Personal coffee",
      amountMinor: "15",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: paidAt,
    });
    await settleHouseholdMonth(a.user.id, hh.id, "2026-08");

    const overview = await getHouseholdCategoryTrends(a.user.id, hh.id, "2026-08", 6);
    expect(seriesTotal(overview, "Rent", "2026-08")).toBe(100n);
    expect(overview.categories.some((c) => c.label === "Food")).toBe(false);
    expect(overview.categories.every((c) => !c.label.startsWith("Settlements "))).toBe(true);

    const cashflow = await getHouseholdCashflowOverview(a.user.id, hh.id, "2026-08");
    expect(cashflow.expenses.find((n) => n.label === "Rent")?.amountMinor).toBe("100");
    expect(seriesTotal(overview, "Rent", "2026-08")?.toString()).toBe(
      cashflow.expenses.find((n) => n.label === "Rent")?.amountMinor,
    );
  });

  it("denies a non-member", async () => {
    const a = await createTestUser("hct2a");
    const stranger = await createTestUser("hct2s");
    userIds.push(a.user.id, stranger.user.id);
    const hh = await createHousehold(a.user.id, { name: "Flat", currency: "EUR" });

    await expect(getHouseholdForMember(stranger.user.id, hh.id)).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(
      getHouseholdCategoryTrends(stranger.user.id, hh.id, "2026-08"),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});
