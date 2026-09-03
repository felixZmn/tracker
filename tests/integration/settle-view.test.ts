import { afterEach, describe, expect, it } from "vitest";
import { cleanupUser, createTestUser } from "./helpers";
import { createHousehold } from "@/src/server/services/household-service";
import { acceptInvite, createInvite, equalShares } from "@/src/server/services/invite-service";
import { createTransaction, updateTransaction } from "@/src/server/services/transaction-service";
import { getSettlement, settleHouseholdMonth } from "@/src/server/services/settlement-service";
import { getWhoOwesWhom } from "@/src/server/services/who-owes-service";
import {
  canStartSettleAttempt,
  obligationLine,
  sanitizeSettleError,
  SETTLE_ERROR_GENERIC,
  SETTLE_ERROR_NOTHING,
  settlePrimaryAction,
} from "@/src/lib/settle-view";
import { moneyToString } from "@/src/server/api/serialize";

const hasDb = !!process.env.DATABASE_URL;
const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

function utcYearMonth(date = new Date()): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

describe.skipIf(!hasDb)("settle view composition", () => {
  it("matches live who-owes-whom and records settlement transfers exactly", async () => {
    const a = await createTestUser("sv1a");
    const b = await createTestUser("sv1b");
    const stranger = await createTestUser("sv1s");
    userIds.push(a.user.id, b.user.id, stranger.user.id);

    const hh = await createHousehold(a.user.id, { name: "View", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));

    const effectiveAt = new Date();
    const yearMonth = utcYearMonth(effectiveAt);
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Rent",
      amountMinor: "10000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt,
      householdId: hh.id,
    });
    await createTransaction(a.user.id, {
      type: "income",
      title: "Rent refund",
      amountMinor: "4000",
      accountId: a.account.id,
      categoryId: a.incomeCat.id,
      effectiveAt,
      householdId: hh.id,
    });

    const live = await getWhoOwesWhom(a.user.id, hh.id, yearMonth);
    expect(live.status).toBe("live");
    expect(live.obligations).toEqual([
      expect.objectContaining({
        fromUserId: b.user.id,
        toUserId: a.user.id,
        amountMinor: 3000n,
      }),
    ]);
    const liveSerialized = live.obligations.map((o) => ({
      fromUserId: o.fromUserId,
      toUserId: o.toUserId,
      amountMinor: moneyToString(o.amountMinor),
    }));

    await expect(getSettlement(a.user.id, hh.id, yearMonth)).rejects.toMatchObject({
      code: "not_found",
    });

    await expect(
      getWhoOwesWhom(stranger.user.id, hh.id, yearMonth),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      getSettlement(stranger.user.id, hh.id, yearMonth),
    ).rejects.toMatchObject({ code: "forbidden" });

    const posted = await settleHouseholdMonth(a.user.id, hh.id, yearMonth);
    expect(
      posted.transfers.map((t) => ({
        fromUserId: t.fromUserId,
        toUserId: t.toUserId,
        amountMinor: t.amountMinor,
      })),
    ).toEqual(liveSerialized);
    expect(posted.transfers.map((t) => t.amountMinor).sort()).toEqual(
      liveSerialized.map((o) => o.amountMinor).sort(),
    );
    expect(settlePrimaryAction("active")).toBe("none");

    const recorded = await getSettlement(a.user.id, hh.id, yearMonth);
    expect(recorded.status).toBe("active");
    expect(recorded.transfers.map((t) => t.amountMinor).sort()).toEqual(
      posted.transfers.map((t) => t.amountMinor).sort(),
    );

    const viewerLine = obligationLine({
      viewerUserId: a.user.id,
      fromUserId: liveSerialized[0]!.fromUserId,
      toUserId: liveSerialized[0]!.toUserId,
      memberLabels: live.memberLabels,
    });
    expect(viewerLine.includes("You") || viewerLine.includes("owes")).toBe(true);
  });

  it("uses live amounts for re-settle confirmation and leaves settlement on cancel", async () => {
    const a = await createTestUser("sv2a");
    const b = await createTestUser("sv2b");
    userIds.push(a.user.id, b.user.id);

    const hh = await createHousehold(a.user.id, { name: "StaleView", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));

    const effectiveAt = new Date();
    const yearMonth = utcYearMonth(effectiveAt);
    const tx = await createTransaction(a.user.id, {
      type: "expense",
      title: "Rent",
      amountMinor: "10000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt,
      householdId: hh.id,
    });

    await settleHouseholdMonth(a.user.id, hh.id, yearMonth);
    await updateTransaction(a.user.id, tx.id, { amountMinor: "20000" });

    const recorded = await getSettlement(a.user.id, hh.id, yearMonth);
    expect(recorded.status).toBe("stale");
    const live = await getWhoOwesWhom(a.user.id, hh.id, yearMonth);
    expect(live.status).toBe("stale");

    const recordedAmounts = recorded.transfers.map((t) => t.amountMinor).sort();
    const liveAmounts = live.obligations
      .map((o) => moneyToString(o.amountMinor))
      .sort();
    expect(liveAmounts).not.toEqual(recordedAmounts);
    expect(settlePrimaryAction("stale")).toBe("resettle");

    const afterCancel = await getSettlement(a.user.id, hh.id, yearMonth);
    expect(afterCancel.status).toBe("stale");
    expect(afterCancel.transfers.map((t) => t.amountMinor).sort()).toEqual(
      recordedAmounts,
    );

    const again = await settleHouseholdMonth(a.user.id, hh.id, yearMonth);
    expect(again.status).toBe("active");
    expect(again.transfers.map((t) => t.amountMinor).sort()).toEqual(liveAmounts);
  });

  it("treats nothing-to-settle as failure and sanitizes foreign errors", async () => {
    const a = await createTestUser("sv3a");
    userIds.push(a.user.id);
    const hh = await createHousehold(a.user.id, { name: "Empty", currency: "EUR" });
    const yearMonth = utcYearMonth();

    await expect(settleHouseholdMonth(a.user.id, hh.id, yearMonth)).rejects.toMatchObject({
      code: "validation_error",
      message: SETTLE_ERROR_NOTHING,
    });
    expect(sanitizeSettleError(SETTLE_ERROR_NOTHING)).toBe(SETTLE_ERROR_NOTHING);
    expect(sanitizeSettleError("leak other@example.com")).toBe(SETTLE_ERROR_GENERIC);
    expect(canStartSettleAttempt(true)).toBe(false);
  });
});
