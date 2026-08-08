import { prisma } from "@/src/server/db/prisma";
import { ServiceError } from "@/src/server/api/service-error";
import {
  assertShareBpsTotal,
  getHouseholdForMember,
  type ShareBpsInput,
} from "@/src/server/services/household-service";
import { SHARE_BPS_TOTAL } from "@/src/server/domain/split";

export async function createInvite(
  inviterUserId: string,
  householdId: string,
  email: string,
) {
  const household = await getHouseholdForMember(inviterUserId, householdId);
  const normalized = email.trim().toLowerCase();
  const invitee = await prisma.user.findFirst({
    where: { email: { equals: normalized, mode: "insensitive" } },
  });
  if (!invitee) {
    throw new ServiceError(
      "not_found",
      "Invitee must already be able to sign in via OIDC",
    );
  }
  if (invitee.id === inviterUserId) {
    throw new ServiceError("validation_error", "Cannot invite yourself");
  }

  const existingMember = await prisma.householdMembership.findFirst({
    where: { householdId, userId: invitee.id, status: "active" },
  });
  if (existingMember) {
    throw new ServiceError("conflict", "User is already a household member");
  }

  const pending = await prisma.householdInvite.findFirst({
    where: { householdId, inviteeUserId: invitee.id, status: "pending" },
  });
  if (pending) {
    return pending;
  }

  return prisma.householdInvite.create({
    data: {
      householdId,
      inviterUserId,
      inviteeUserId: invitee.id,
      status: "pending",
    },
  });
}

export async function listPendingInvitesForUser(userId: string) {
  return prisma.householdInvite.findMany({
    where: { inviteeUserId: userId, status: "pending" },
    include: { household: true },
    orderBy: { createdAt: "desc" },
  });
}

export async function acceptInvite(
  inviteeUserId: string,
  inviteId: string,
  shares: ShareBpsInput[],
) {
  const invite = await prisma.householdInvite.findUnique({
    where: { id: inviteId },
    include: { household: true },
  });
  if (!invite || invite.inviteeUserId !== inviteeUserId) {
    throw new ServiceError("not_found", "Invite not found");
  }
  if (invite.status !== "pending") {
    throw new ServiceError("conflict", "Invite is not pending");
  }

  const invitee = await prisma.user.findUniqueOrThrow({
    where: { id: inviteeUserId },
  });
  if (!invitee.currency || invitee.currency !== invite.household.currency) {
    throw new ServiceError(
      "conflict",
      "Personal currency must match the household currency",
    );
  }

  assertShareBpsTotal(shares);
  const shareUserIds = new Set(shares.map((s) => s.userId));
  if (!shareUserIds.has(inviteeUserId)) {
    throw new ServiceError("validation_error", "Shares must include the invitee");
  }

  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const active = await tx.householdMembership.findMany({
      where: { householdId: invite.householdId, status: "active" },
    });
    const expected = new Set([...active.map((m) => m.userId), inviteeUserId]);
    if (shareUserIds.size !== expected.size || [...expected].some((id) => !shareUserIds.has(id))) {
      throw new ServiceError(
        "validation_error",
        "Shares must include exactly all members after accept",
      );
    }

    await tx.householdInvite.update({
      where: { id: inviteId },
      data: { status: "accepted", respondedAt: now },
    });

    await tx.householdMembership.upsert({
      where: {
        householdId_userId: {
          householdId: invite.householdId,
          userId: inviteeUserId,
        },
      },
      create: {
        householdId: invite.householdId,
        userId: inviteeUserId,
        status: "active",
        joinedAt: now,
      },
      update: {
        status: "active",
        joinedAt: now,
        leftAt: null,
      },
    });

    await tx.splitRatioVersion.updateMany({
      where: { householdId: invite.householdId, effectiveTo: null },
      data: { effectiveTo: now },
    });

    const version = await tx.splitRatioVersion.create({
      data: {
        householdId: invite.householdId,
        effectiveFrom: now,
        createdByUserId: inviteeUserId,
        shares: {
          create: shares.map((s) => ({
            userId: s.userId,
            shareBps: s.shareBps,
          })),
        },
      },
    });

    return { inviteId, householdId: invite.householdId, splitRatioVersionId: version.id };
  });
}

export async function declineInvite(inviteeUserId: string, inviteId: string) {
  const invite = await prisma.householdInvite.findUnique({ where: { id: inviteId } });
  if (!invite || invite.inviteeUserId !== inviteeUserId) {
    throw new ServiceError("not_found", "Invite not found");
  }
  if (invite.status !== "pending") {
    throw new ServiceError("conflict", "Invite is not pending");
  }
  return prisma.householdInvite.update({
    where: { id: inviteId },
    data: { status: "declined", respondedAt: new Date() },
  });
}

/** Helper for tests: accept with equal split across members including invitee. */
export function equalShares(userIds: string[]): ShareBpsInput[] {
  const n = userIds.length;
  if (n === 0) return [];
  const base = Math.floor(SHARE_BPS_TOTAL / n);
  const shares = userIds
    .slice()
    .sort()
    .map((userId) => ({ userId, shareBps: base }));
  let rem = SHARE_BPS_TOTAL - base * n;
  let i = 0;
  while (rem > 0) {
    shares[i % shares.length]!.shareBps += 1;
    rem -= 1;
    i += 1;
  }
  return shares;
}
