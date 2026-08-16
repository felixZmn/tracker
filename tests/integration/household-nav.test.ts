import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/src/server/db/prisma";
import { createTestUser, cleanupUser } from "./helpers";
import { resolvePrimaryHousehold } from "@/src/lib/household-nav";
import {
  createHousehold,
  getHouseholdForMember,
  listHouseholdsForUser,
  touchLastUsedHousehold,
} from "@/src/server/services/household-service";
import { acceptInvite, createInvite, equalShares } from "@/src/server/services/invite-service";
import { removeHouseholdMember } from "@/src/server/services/membership-service";

const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

describe("household navigation last-used", () => {
  it("stores last-used on create and updates it only for members", async () => {
    const a = await createTestUser("nav-a");
    const b = await createTestUser("nav-b");
    userIds.push(a.user.id, b.user.id);

    const hh = await createHousehold(a.user.id, { name: "Nav Home", currency: "EUR" });
    const afterCreate = await prisma.user.findUniqueOrThrow({ where: { id: a.user.id } });
    expect(afterCreate.lastUsedHouseholdId).toBe(hh.id);

    await touchLastUsedHousehold(b.user.id, hh.id);
    const stranger = await prisma.user.findUniqueOrThrow({ where: { id: b.user.id } });
    expect(stranger.lastUsedHouseholdId).toBeNull();

    const hh2 = await createHousehold(a.user.id, { name: "Nav Other", currency: "EUR" });
    await touchLastUsedHousehold(a.user.id, hh2.id);
    const afterTouch = await prisma.user.findUniqueOrThrow({ where: { id: a.user.id } });
    expect(afterTouch.lastUsedHouseholdId).toBe(hh2.id);
  });

  it("ignores stale last-used after leave", async () => {
    const a = await createTestUser("nav-leave-a");
    const b = await createTestUser("nav-leave-b");
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, { name: "Leave me", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));
    await touchLastUsedHousehold(b.user.id, hh.id);

    await removeHouseholdMember(b.user.id, hh.id, b.user.id);

    const left = await prisma.user.findUniqueOrThrow({ where: { id: b.user.id } });
    const remaining = await listHouseholdsForUser(b.user.id);
    expect(
      resolvePrimaryHousehold({
        lastUsedId: left.lastUsedHouseholdId,
        membershipIds: remaining.map((h) => h.id),
      }),
    ).toBeNull();
  });

  it("resolves a single membership and denies non-members", async () => {
    const a = await createTestUser("nav-one");
    const stranger = await createTestUser("nav-stranger");
    userIds.push(a.user.id, stranger.user.id);
    const hh = await createHousehold(a.user.id, { name: "Only", currency: "EUR" });

    const ids = (await listHouseholdsForUser(a.user.id)).map((h) => h.id);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: a.user.id } });
    expect(
      resolvePrimaryHousehold({ lastUsedId: user.lastUsedHouseholdId, membershipIds: ids }),
    ).toBe(hh.id);

    expect(
      resolvePrimaryHousehold({
        lastUsedId: null,
        membershipIds: (await listHouseholdsForUser(stranger.user.id)).map((h) => h.id),
      }),
    ).toBeNull();

    await expect(getHouseholdForMember(stranger.user.id, hh.id)).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("returns the touched household as primary and lists only active memberships", async () => {
    const a = await createTestUser("nav-switch");
    userIds.push(a.user.id);
    const first = await createHousehold(a.user.id, { name: "Alpha", currency: "EUR" });
    const second = await createHousehold(a.user.id, { name: "Beta", currency: "EUR" });
    await touchLastUsedHousehold(a.user.id, second.id);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: a.user.id } });
    const ids = (await listHouseholdsForUser(a.user.id)).map((h) => h.id);
    expect(
      resolvePrimaryHousehold({ lastUsedId: user.lastUsedHouseholdId, membershipIds: ids }),
    ).toBe(second.id);
    expect(ids.sort()).toEqual([first.id, second.id].sort());
  });

  it("denies settings-equivalent access after leave", async () => {
    const a = await createTestUser("nav-set-a");
    const b = await createTestUser("nav-set-b");
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, { name: "Settings", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));

    await expect(getHouseholdForMember(b.user.id, hh.id)).resolves.toMatchObject({ id: hh.id });
    await removeHouseholdMember(b.user.id, hh.id, b.user.id);
    await expect(getHouseholdForMember(b.user.id, hh.id)).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("sets last-used on accept and still denies a non-invitee", async () => {
    const a = await createTestUser("nav-inv-a");
    const b = await createTestUser("nav-inv-b");
    const c = await createTestUser("nav-inv-c");
    userIds.push(a.user.id, b.user.id, c.user.id);
    const hh = await createHousehold(a.user.id, { name: "Invite nav", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);

    await expect(
      acceptInvite(c.user.id, invite.id, equalShares([a.user.id, c.user.id])),
    ).rejects.toMatchObject({ code: "not_found" });

    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));
    const joined = await prisma.user.findUniqueOrThrow({ where: { id: b.user.id } });
    expect(joined.lastUsedHouseholdId).toBe(hh.id);
  });
});
