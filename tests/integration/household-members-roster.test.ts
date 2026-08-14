import { afterEach, describe, expect, it } from "vitest";
import { createTestUser, cleanupUser } from "./helpers";
import {
  createHousehold,
  createSplitRatioVersion,
  listHouseholdRoster,
} from "@/src/server/services/household-service";
import { createInvite, acceptInvite, equalShares } from "@/src/server/services/invite-service";
import { SHARE_BPS_TOTAL } from "@/src/server/domain/split";
import { ServiceError } from "@/src/server/api/service-error";

const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

describe("household members roster", () => {
  it("lists active members with labels and pending invites separately", async () => {
    const a = await createTestUser("roster-a");
    const b = await createTestUser("roster-b");
    const c = await createTestUser("roster-c");
    const d = await createTestUser("roster-d");
    userIds.push(a.user.id, b.user.id, c.user.id, d.user.id);

    const hh = await createHousehold(a.user.id, { name: "Roster", currency: "EUR" });
    const inviteB = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, inviteB.id, equalShares([a.user.id, b.user.id]));
    await createInvite(a.user.id, hh.id, c.user.email!);

    const roster = await listHouseholdRoster(a.user.id, hh.id);
    expect(roster.items).toHaveLength(2);
    expect(roster.items.map((m) => m.userId).sort()).toEqual([a.user.id, b.user.id].sort());
    for (const member of roster.items) {
      expect(member.label).toBeTruthy();
      expect(member.label).not.toBe(member.userId);
    }
    expect(roster.items.reduce((acc, m) => acc + m.shareBps, 0)).toBe(SHARE_BPS_TOTAL);
    expect(roster.pendingInvites.map((p) => p.inviteeEmail)).toEqual([c.user.email]);
    expect(roster.items.some((m) => m.email === c.user.email)).toBe(false);

    await expect(listHouseholdRoster(d.user.id, hh.id)).rejects.toMatchObject({
      code: "forbidden",
    } satisfies Partial<ServiceError>);
  });

  it("keeps a 0% member on the roster (FR-016)", async () => {
    const a = await createTestUser("zero-a");
    const b = await createTestUser("zero-b");
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, { name: "Zero", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));

    await createSplitRatioVersion(a.user.id, hh.id, [
      { userId: a.user.id, shareBps: SHARE_BPS_TOTAL },
      { userId: b.user.id, shareBps: 0 },
    ]);

    const roster = await listHouseholdRoster(a.user.id, hh.id);
    const zero = roster.items.find((m) => m.userId === b.user.id);
    expect(zero).toBeDefined();
    expect(zero?.shareBps).toBe(0);
    expect(zero?.label).not.toBe(b.user.id);
    expect(roster.items.reduce((acc, m) => acc + m.shareBps, 0)).toBe(SHARE_BPS_TOTAL);
  });
});
