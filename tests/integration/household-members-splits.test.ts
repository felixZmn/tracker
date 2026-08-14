import { afterEach, describe, expect, it } from "vitest";
import { createTestUser, cleanupUser } from "./helpers";
import {
  createHousehold,
  createSplitRatioVersion,
  listHouseholdRoster,
  listSplitRatioVersions,
} from "@/src/server/services/household-service";
import {
  createInvite,
  acceptInvite,
  equalShares,
  listPendingInvitesForUser,
} from "@/src/server/services/invite-service";
import { createTransaction } from "@/src/server/services/transaction-service";
import { getWhoOwesWhom } from "@/src/server/services/who-owes-service";
import { allocateByShareBps, SHARE_BPS_TOTAL } from "@/src/server/domain/split";

const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

async function twoMemberHousehold() {
  const a = await createTestUser("split-a");
  const b = await createTestUser("split-b");
  userIds.push(a.user.id, b.user.id);
  const hh = await createHousehold(a.user.id, { name: "Splits", currency: "EUR" });
  const invite = await createInvite(a.user.id, hh.id, b.user.email!);
  await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));
  return { a, b, hh };
}

function yearMonth(at: Date) {
  return `${at.getUTCFullYear()}-${String(at.getUTCMonth() + 1).padStart(2, "0")}`;
}

function utcMonthsFrom(base: Date, deltaMonths: number, day: number, hour = 12) {
  return new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + deltaMonths, day, hour, 0, 0),
  );
}

describe("household default splits", () => {
  it("saves 70/30, rejects invalid totals, and allocates before/after + override", async () => {
    const { a, b, hh } = await twoMemberHousehold();
    const beforeAt = new Date();
    const splitAt = utcMonthsFrom(beforeAt, 1, 1, 0);
    const afterAt = utcMonthsFrom(beforeAt, 1, 15);
    const overrideAt = utcMonthsFrom(beforeAt, 2, 15);
    const zeroFrom = utcMonthsFrom(beforeAt, 3, 1, 0);
    const zeroAt = utcMonthsFrom(beforeAt, 3, 15);

    await createTransaction(a.user.id, {
      type: "expense",
      title: "Before default change",
      amountMinor: "10000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: beforeAt,
      householdId: hh.id,
    });

    await createTransaction(a.user.id, {
      type: "expense",
      title: "Override stays",
      amountMinor: "10000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: overrideAt,
      householdId: hh.id,
      splitOverride: [
        { userId: a.user.id, shareBps: SHARE_BPS_TOTAL },
        { userId: b.user.id, shareBps: 0 },
      ],
    });

    const priorCurrent = (await listSplitRatioVersions(a.user.id, hh.id)).find(
      (v) => v.effectiveTo === null,
    );

    await expect(
      createSplitRatioVersion(a.user.id, hh.id, [
        { userId: a.user.id, shareBps: 7000 },
        { userId: b.user.id, shareBps: 2000 },
      ]),
    ).rejects.toMatchObject({ code: "validation_error" });

    await expect(
      createSplitRatioVersion(a.user.id, hh.id, [{ userId: a.user.id, shareBps: SHARE_BPS_TOTAL }]),
    ).rejects.toMatchObject({ code: "validation_error" });

    const unchanged = (await listSplitRatioVersions(a.user.id, hh.id)).find(
      (v) => v.id === priorCurrent?.id,
    );
    expect(unchanged?.effectiveTo).toBeNull();

    await createSplitRatioVersion(
      a.user.id,
      hh.id,
      [
        { userId: a.user.id, shareBps: 7000 },
        { userId: b.user.id, shareBps: 3000 },
      ],
      splitAt,
    );

    await createTransaction(a.user.id, {
      type: "expense",
      title: "After default change",
      amountMinor: "10000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: afterAt,
      householdId: hh.id,
    });

    const beforeOwes = await getWhoOwesWhom(a.user.id, hh.id, yearMonth(beforeAt));
    const equalAlloc = allocateByShareBps(10000n, [
      { userId: a.user.id, shareBps: 5000 },
      { userId: b.user.id, shareBps: 5000 },
    ]);
    const bEqualShare = equalAlloc.find((s) => s.userId === b.user.id)!.amountMinor;
    expect(beforeOwes.obligations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fromUserId: b.user.id,
          toUserId: a.user.id,
          amountMinor: bEqualShare,
        }),
      ]),
    );

    const afterOwes = await getWhoOwesWhom(a.user.id, hh.id, yearMonth(afterAt));
    const seventyAlloc = allocateByShareBps(10000n, [
      { userId: a.user.id, shareBps: 7000 },
      { userId: b.user.id, shareBps: 3000 },
    ]);
    const bSeventy = seventyAlloc.find((s) => s.userId === b.user.id)!.amountMinor;
    expect(afterOwes.obligations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fromUserId: b.user.id,
          toUserId: a.user.id,
          amountMinor: bSeventy,
        }),
      ]),
    );

    const overrideMonth = await getWhoOwesWhom(a.user.id, hh.id, yearMonth(overrideAt));
    expect(overrideMonth.obligations.find((o) => o.fromUserId === b.user.id)).toBeUndefined();

    await createSplitRatioVersion(
      a.user.id,
      hh.id,
      [
        { userId: a.user.id, shareBps: SHARE_BPS_TOTAL },
        { userId: b.user.id, shareBps: 0 },
      ],
      zeroFrom,
    );
    const stillOverride = await getWhoOwesWhom(a.user.id, hh.id, yearMonth(overrideAt));
    expect(stillOverride.obligations.find((o) => o.fromUserId === b.user.id)).toBeUndefined();
    const stillSeventy = await getWhoOwesWhom(a.user.id, hh.id, yearMonth(afterAt));
    expect(stillSeventy.obligations.find((o) => o.fromUserId === b.user.id)?.amountMinor).toBe(
      bSeventy,
    );

    await createTransaction(a.user.id, {
      type: "expense",
      title: "Zero default",
      amountMinor: "10000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: zeroAt,
      householdId: hh.id,
    });
    const zeroOwes = await getWhoOwesWhom(a.user.id, hh.id, yearMonth(zeroAt));
    expect(zeroOwes.obligations.find((o) => o.fromUserId === b.user.id)).toBeUndefined();

    const versions = await listSplitRatioVersions(a.user.id, hh.id);
    for (const version of versions) {
      for (const share of version.shares) {
        expect(share.label).toBeTruthy();
        expect(share.label).not.toBe(share.userId);
      }
    }

    const roster = await listHouseholdRoster(a.user.id, hh.id);
    expect(roster.items.find((m) => m.userId === b.user.id)?.shareBps).toBe(0);
  });

  it("lets the invitee set a non-equal split and rejects incomplete shares", async () => {
    const a = await createTestUser("inv-a");
    const b = await createTestUser("inv-b");
    const c = await createTestUser("inv-c");
    userIds.push(a.user.id, b.user.id, c.user.id);
    const hh = await createHousehold(a.user.id, { name: "Invite split", currency: "EUR" });
    const inviteB = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, inviteB.id, equalShares([a.user.id, b.user.id]));

    const inviteC = await createInvite(a.user.id, hh.id, c.user.email!);
    await expect(
      acceptInvite(c.user.id, inviteC.id, [
        { userId: a.user.id, shareBps: 5000 },
        { userId: b.user.id, shareBps: 5000 },
      ]),
    ).rejects.toMatchObject({ code: "validation_error" });
    await expect(
      acceptInvite(c.user.id, inviteC.id, [
        { userId: a.user.id, shareBps: 4000 },
        { userId: b.user.id, shareBps: 4000 },
        { userId: c.user.id, shareBps: 1000 },
      ]),
    ).rejects.toMatchObject({ code: "validation_error" });

    const pending = await listPendingInvitesForUser(c.user.id);
    expect(pending.map((p) => p.id)).toContain(inviteC.id);

    await acceptInvite(c.user.id, inviteC.id, [
      { userId: a.user.id, shareBps: 5000 },
      { userId: b.user.id, shareBps: 3000 },
      { userId: c.user.id, shareBps: 2000 },
    ]);

    const current = (await listSplitRatioVersions(a.user.id, hh.id)).find(
      (v) => v.effectiveTo === null,
    );
    const byId = new Map(current?.shares.map((s) => [s.userId, s.shareBps]));
    expect(byId.get(a.user.id)).toBe(5000);
    expect(byId.get(b.user.id)).toBe(3000);
    expect(byId.get(c.user.id)).toBe(2000);
  });
});
