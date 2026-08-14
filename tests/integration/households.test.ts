import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/src/server/db/prisma";
import { createTestUser, cleanupUser } from "./helpers";
import {
  createHousehold,
  getHouseholdForMember,
  listSplitRatioVersions,
} from "@/src/server/services/household-service";
import {
  acceptInvite,
  createInvite,
  equalShares,
  getInviteDetailForUser,
  listPendingInvitesForUser,
} from "@/src/server/services/invite-service";
import { SHARE_BPS_TOTAL } from "@/src/server/domain/split";
import { upsertUserOnLogin } from "@/src/server/services/user-service";
import { setUserCurrency } from "@/src/server/services/currency-service";

const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

describe("households", () => {
  it("creates household with 10000 bps for creator", async () => {
    const a = await createTestUser("ha");
    userIds.push(a.user.id);
    const hh = await createHousehold(a.user.id, { name: "Home", currency: "EUR" });
    const versions = await listSplitRatioVersions(a.user.id, hh.id);
    expect(versions[0]?.shares).toEqual([
      expect.objectContaining({
        userId: a.user.id,
        shareBps: SHARE_BPS_TOTAL,
        label: a.user.displayName,
      }),
    ]);
  });

  it("adopts household currency when personal currency is unset", async () => {
    const raw = await upsertUserOnLogin({
      oidcSubject: `test-issuer|hh-nocurrency-${Date.now()}`,
      email: `hh-nocurrency-${Date.now()}@example.com`,
      displayName: "No Currency",
    });
    userIds.push(raw.id);
    expect(raw.currency).toBeNull();

    const hh = await createHousehold(raw.id, { name: "Fresh", currency: "EUR" });
    expect(hh.currency).toBe("EUR");
    const refreshed = await prisma.user.findUniqueOrThrow({ where: { id: raw.id } });
    expect(refreshed.currency).toBe("EUR");
  });

  it("invite pending then accept; non-member denied", async () => {
    const a = await createTestUser("hb");
    const b = await createTestUser("hc");
    userIds.push(a.user.id, b.user.id);
    const hh = await createHousehold(a.user.id, { name: "Pair", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, b.user.email!);
    expect(invite.status).toBe("pending");

    await expect(getHouseholdForMember(b.user.id, hh.id)).rejects.toMatchObject({
      code: "forbidden",
    });

    await acceptInvite(b.user.id, invite.id, equalShares([a.user.id, b.user.id]));
    const hhB = await getHouseholdForMember(b.user.id, hh.id);
    expect(hhB.id).toBe(hh.id);
  });

  it("allows invite for unknown email with expiry and token", async () => {
    const a = await createTestUser("hd");
    userIds.push(a.user.id);
    const hh = await createHousehold(a.user.id, { name: "Solo", currency: "EUR" });
    const invite = await createInvite(a.user.id, hh.id, "nobody@example.com");
    expect(invite.status).toBe("pending");
    expect(invite.inviteeUserId).toBeNull();
    expect(invite.inviteeEmail).toBe("nobody@example.com");
    expect(invite.expiresAt).toBeTruthy();
    expect(["sent", "logged", "pending", "failed"]).toContain(invite.emailLastStatus);
  });

  it("lets a later-created user load and accept an email-only invite", async () => {
    const a = await createTestUser("he");
    userIds.push(a.user.id);
    const hh = await createHousehold(a.user.id, { name: "Late join", currency: "EUR" });
    const email = `late-join-${Date.now()}@example.com`;
    const invite = await createInvite(a.user.id, hh.id, email);
    expect(invite.inviteeUserId).toBeNull();

    const b = await upsertUserOnLogin({
      oidcSubject: `test-issuer|late-join-${Date.now()}`,
      email,
      displayName: "Late Join",
    });
    userIds.push(b.id);
    await setUserCurrency(b.id, "EUR");

    const pending = await listPendingInvitesForUser(b.id);
    expect(pending.map((p) => p.id)).toContain(invite.id);

    const detail = await getInviteDetailForUser(b.id, invite.id);
    expect(detail.suggestedShares).toHaveLength(2);
    expect(detail.suggestedShares.map((s) => s.userId).sort()).toEqual([a.user.id, b.id].sort());
    expect(detail.suggestedShares.map((s) => s.label).sort()).toEqual(
      [a.user.displayName ?? a.user.email, "You"].sort(),
    );

    await acceptInvite(b.id, invite.id, detail.suggestedShares);
    const hhB = await getHouseholdForMember(b.id, hh.id);
    expect(hhB.id).toBe(hh.id);
  });
});
