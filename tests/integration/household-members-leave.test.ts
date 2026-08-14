import { afterEach, describe, expect, it } from "vitest";
import { createTestUser, cleanupUser } from "./helpers";
import {
  createHousehold,
  createSplitRatioVersion,
  getHouseholdForMember,
  listHouseholdRoster,
  listSplitRatioVersions,
} from "@/src/server/services/household-service";
import { createInvite, acceptInvite, equalShares } from "@/src/server/services/invite-service";
import { createTransaction, listTransactions } from "@/src/server/services/transaction-service";
import { settleHouseholdMonth } from "@/src/server/services/settlement-service";
import { removeHouseholdMember } from "@/src/server/services/membership-service";
import { scaleRemainingShares, SHARE_BPS_TOTAL } from "@/src/server/domain/split";

const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

async function twoMemberHousehold(suffix: string) {
  const a = await createTestUser(`${suffix}-a`);
  const b = await createTestUser(`${suffix}-b`);
  userIds.push(a.user.id, b.user.id);
  const hh = await createHousehold(a.user.id, { name: suffix, currency: "EUR" });
  const invite = await createInvite(a.user.id, hh.id, b.user.email!);
  await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));
  return { a, b, hh };
}

async function threeMemberHousehold(suffix: string) {
  const { a, b, hh } = await twoMemberHousehold(suffix);
  const c = await createTestUser(`${suffix}-c`);
  userIds.push(c.user.id);
  const invite = await createInvite(a.user.id, hh.id, c.user.email!);
  await acceptInvite(c.user.id, invite.id, equalShares([a.user.id, b.user.id, c.user.id]));
  return { a, b, c, hh };
}

function yearMonth(at: Date) {
  return `${at.getUTCFullYear()}-${String(at.getUTCMonth() + 1).padStart(2, "0")}`;
}

describe("leave household", () => {
  it("blocks leave when the member is listed in an unsettled effective split", async () => {
    const { a, b, hh } = await twoMemberHousehold("split-only");
    const at = new Date();
    await createTransaction(a.user.id, {
      type: "expense",
      title: "A paid, B in split",
      amountMinor: "10000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: at,
      householdId: hh.id,
    });

    await expect(removeHouseholdMember(b.user.id, hh.id, b.user.id)).rejects.toMatchObject({
      code: "conflict",
      message: expect.stringContaining(yearMonth(at)),
    });
  });

  it("blocks leave when the member paid an unsettled expense", async () => {
    const { a, b, hh } = await twoMemberHousehold("payer");
    const at = new Date();
    await createTransaction(b.user.id, {
      type: "expense",
      title: "B paid",
      amountMinor: "4000",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      effectiveAt: at,
      householdId: hh.id,
    });

    await expect(removeHouseholdMember(b.user.id, hh.id, b.user.id)).rejects.toMatchObject({
      code: "conflict",
      message: expect.stringContaining(yearMonth(at)),
    });

    await settleHouseholdMonth(a.user.id, hh.id, yearMonth(at));
    await removeHouseholdMember(b.user.id, hh.id, b.user.id);
    await expect(listHouseholdRoster(b.user.id, hh.id)).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("does not block when unsettled expenses neither list nor are paid by the member", async () => {
    const { a, b, c, hh } = await threeMemberHousehold("neither");
    const at = new Date();
    await createTransaction(a.user.id, {
      type: "expense",
      title: "A and C only",
      amountMinor: "8000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: at,
      householdId: hh.id,
      splitOverride: [
        { userId: a.user.id, shareBps: 5000 },
        { userId: c.user.id, shareBps: 5000 },
      ],
    });

    await removeHouseholdMember(b.user.id, hh.id, b.user.id);
    await expect(getHouseholdForMember(b.user.id, hh.id)).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("scales remaining shares when leave has no body", async () => {
    const { a, b, c, hh } = await threeMemberHousehold("scale");
    await createSplitRatioVersion(a.user.id, hh.id, [
      { userId: a.user.id, shareBps: 5000 },
      { userId: b.user.id, shareBps: 3000 },
      { userId: c.user.id, shareBps: 2000 },
    ]);
    const expected = scaleRemainingShares([
      { userId: a.user.id, shareBps: 5000 },
      { userId: b.user.id, shareBps: 3000 },
    ]);

    await removeHouseholdMember(a.user.id, hh.id, c.user.id);
    const current = (await listSplitRatioVersions(a.user.id, hh.id)).find(
      (v) => v.effectiveTo === null,
    );
    const byId = new Map(current?.shares.map((s) => [s.userId, s.shareBps]));
    expect(byId.get(a.user.id)).toBe(expected.find((s) => s.userId === a.user.id)?.shareBps);
    expect(byId.get(b.user.id)).toBe(expected.find((s) => s.userId === b.user.id)?.shareBps);
    expect([...byId.values()].reduce((acc, n) => acc + n, 0)).toBe(SHARE_BPS_TOTAL);
    expect(byId.has(c.user.id)).toBe(false);
  });

  it("assigns equal shares when departing member held 100% (R=0)", async () => {
    const { a, b, c, hh } = await threeMemberHousehold("r0");
    await createSplitRatioVersion(a.user.id, hh.id, [
      { userId: a.user.id, shareBps: SHARE_BPS_TOTAL },
      { userId: b.user.id, shareBps: 0 },
      { userId: c.user.id, shareBps: 0 },
    ]);

    await removeHouseholdMember(b.user.id, hh.id, a.user.id);
    const current = (await listSplitRatioVersions(b.user.id, hh.id)).find(
      (v) => v.effectiveTo === null,
    );
    const byId = new Map(current?.shares.map((s) => [s.userId, s.shareBps]));
    expect(byId.get(b.user.id)).toBe(5000);
    expect(byId.get(c.user.id)).toBe(5000);
  });

  it("uses explicit remaining shares and rejects invalid replacement", async () => {
    const { a, b, hh } = await twoMemberHousehold("explicit");
    await createSplitRatioVersion(a.user.id, hh.id, [
      { userId: a.user.id, shareBps: 7000 },
      { userId: b.user.id, shareBps: 3000 },
    ]);

    await expect(
      removeHouseholdMember(a.user.id, hh.id, b.user.id, [
        { userId: a.user.id, shareBps: 5000 },
        { userId: b.user.id, shareBps: 5000 },
      ]),
    ).rejects.toMatchObject({ code: "validation_error" });

    const still = await listHouseholdRoster(b.user.id, hh.id);
    expect(still.items.map((m) => m.userId).sort()).toEqual([a.user.id, b.user.id].sort());

    await expect(
      removeHouseholdMember(a.user.id, hh.id, b.user.id, [{ userId: a.user.id, shareBps: 9999 }]),
    ).rejects.toMatchObject({ code: "validation_error" });

    const personal = await createTransaction(b.user.id, {
      type: "expense",
      title: "Keep me",
      amountMinor: "250",
      accountId: b.account.id,
      categoryId: b.expenseCat.id,
      effectiveAt: new Date().toISOString(),
    });

    await removeHouseholdMember(a.user.id, hh.id, b.user.id, [
      { userId: a.user.id, shareBps: SHARE_BPS_TOTAL },
    ]);
    const current = (await listSplitRatioVersions(a.user.id, hh.id)).find(
      (v) => v.effectiveTo === null,
    );
    expect(current?.shares).toEqual([
      expect.objectContaining({ userId: a.user.id, shareBps: SHARE_BPS_TOTAL }),
    ]);
    await expect(listHouseholdRoster(b.user.id, hh.id)).rejects.toMatchObject({
      code: "forbidden",
    });
    const txs = await listTransactions(b.user.id);
    expect(txs.some((t) => t.id === personal.id)).toBe(true);
  });

  it("blocks the last remaining member", async () => {
    const a = await createTestUser("last-a");
    userIds.push(a.user.id);
    const hh = await createHousehold(a.user.id, { name: "Solo", currency: "EUR" });
    await expect(removeHouseholdMember(a.user.id, hh.id, a.user.id)).rejects.toMatchObject({
      code: "conflict",
      message: expect.stringMatching(/last/i),
    });
  });
});
