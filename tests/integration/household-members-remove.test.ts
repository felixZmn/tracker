import { afterEach, describe, expect, it } from "vitest";
import { createTestUser, cleanupUser } from "./helpers";
import {
  createHousehold,
  listHouseholdRoster,
} from "@/src/server/services/household-service";
import { createInvite, acceptInvite, equalShares } from "@/src/server/services/invite-service";
import { createTransaction } from "@/src/server/services/transaction-service";
import { removeHouseholdMember } from "@/src/server/services/membership-service";
import { SHARE_BPS_TOTAL } from "@/src/server/domain/split";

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

describe("remove another household member", () => {
  it("lets A remove settled B; B cannot read roster", async () => {
    const { a, b, hh } = await twoMemberHousehold("rm-ok");
    await removeHouseholdMember(a.user.id, hh.id, b.user.id);
    await expect(listHouseholdRoster(b.user.id, hh.id)).rejects.toMatchObject({
      code: "forbidden",
    });
    const roster = await listHouseholdRoster(a.user.id, hh.id);
    expect(roster.items.map((m) => m.userId)).toEqual([a.user.id]);
  });

  it("blocks remove on FR-010 and last member; non-member cannot remove", async () => {
    const { a, b, hh } = await twoMemberHousehold("rm-gate");
    const c = await createTestUser("rm-c");
    userIds.push(c.user.id);
    const at = new Date();
    await createTransaction(a.user.id, {
      type: "expense",
      title: "Unsettled",
      amountMinor: "10000",
      accountId: a.account.id,
      categoryId: a.expenseCat.id,
      effectiveAt: at,
      householdId: hh.id,
    });

    await expect(removeHouseholdMember(a.user.id, hh.id, b.user.id)).rejects.toMatchObject({
      code: "conflict",
      message: expect.stringContaining(
        `${at.getUTCFullYear()}-${String(at.getUTCMonth() + 1).padStart(2, "0")}`,
      ),
    });

    await expect(removeHouseholdMember(c.user.id, hh.id, b.user.id)).rejects.toMatchObject({
      code: "forbidden",
    });

    const solo = await createHousehold(c.user.id, { name: "C solo", currency: "EUR" });
    await expect(removeHouseholdMember(c.user.id, solo.id, c.user.id)).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("rejects invalid replacement shares and leaves the member active", async () => {
    const { a, b, hh } = await twoMemberHousehold("rm-invalid");
    await expect(
      removeHouseholdMember(a.user.id, hh.id, b.user.id, [
        { userId: a.user.id, shareBps: 4000 },
        { userId: b.user.id, shareBps: 6000 },
      ]),
    ).rejects.toMatchObject({ code: "validation_error" });

    const roster = await listHouseholdRoster(b.user.id, hh.id);
    expect(roster.items.map((m) => m.userId).sort()).toEqual([a.user.id, b.user.id].sort());
    expect(roster.items.reduce((acc, m) => acc + m.shareBps, 0)).toBe(SHARE_BPS_TOTAL);
  });
});
