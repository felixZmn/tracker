import { createHash, randomBytes } from "node:crypto";
import type { Household, HouseholdInvite } from "@/src/generated/prisma/client";
import { prisma } from "@/src/server/db/prisma";
import { escapeHtml } from "@/src/server/api/sanitize";
import { ServiceError } from "@/src/server/api/service-error";
import { sendMail } from "@/src/server/mail/transport";
import {
  assertShareBpsTotal,
  getHouseholdForMember,
  type ShareBpsInput,
} from "@/src/server/services/household-service";
import { SHARE_BPS_TOTAL } from "@/src/server/domain/split";

type InviteWithHousehold = HouseholdInvite & { household: Household };

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function generateInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

function inviteBaseUrl(): string {
  return (process.env.APP_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

/** HTML body for household invite email; escapes the household name. */
export function buildInviteEmailHtml(householdName: string, link: string): string {
  return `<p>You've been invited to join the household <strong>${escapeHtml(householdName)}</strong>.</p><p><a href="${link}">Accept invitation</a></p><p>This link expires in 7 days.</p>`;
}

function isInviteExpired(invite: HouseholdInvite): boolean {
  return invite.expiresAt != null && invite.expiresAt.getTime() < Date.now();
}

function assertInviteUsable(invite: HouseholdInvite) {
  if (invite.status !== "pending") {
    throw new ServiceError("conflict", "Invite is not pending");
  }
  if (isInviteExpired(invite)) {
    throw new ServiceError("not_found", "Invite has expired");
  }
}

/**
 * Bound-user gate for invite-id routes: only the pre-bound invitee may use them.
 * E-mail matching is intentionally not used (Authentik may lack verified mail).
 */
async function requireBoundInvitee(userId: string, invite: HouseholdInvite) {
  if (invite.inviteeUserId !== userId) {
    throw new ServiceError("not_found", "Invite not found");
  }
  return prisma.user.findUniqueOrThrow({ where: { id: userId } });
}

/**
 * Token gate: valid token + signed-in user. If already bound to someone else, deny.
 */
async function assertTokenInviteAccessible(userId: string, invite: HouseholdInvite) {
  if (invite.inviteeUserId != null && invite.inviteeUserId !== userId) {
    throw new ServiceError("not_found", "Invite not found");
  }
  return prisma.user.findUniqueOrThrow({ where: { id: userId } });
}

function memberLabel(
  user: { id: string; displayName: string | null; email: string | null },
  inviteeUserId: string,
) {
  if (user.id === inviteeUserId) return "You";
  return user.displayName?.trim() || user.email || "Member";
}

async function suggestedSharesForInvitee(householdId: string, inviteeUserId: string) {
  const members = await prisma.householdMembership.findMany({
    where: { householdId, status: "active" },
    include: { user: { select: { id: true, displayName: true, email: true } } },
  });
  const invitee = await prisma.user.findUniqueOrThrow({
    where: { id: inviteeUserId },
    select: { id: true, displayName: true, email: true },
  });
  const byId = new Map<string, { id: string; displayName: string | null; email: string | null }>();
  for (const member of members) {
    byId.set(member.user.id, member.user);
  }
  byId.set(invitee.id, invitee);
  return equalShares([...byId.keys()]).map((share) => ({
    ...share,
    label: memberLabel(byId.get(share.userId)!, inviteeUserId),
  }));
}

async function serializeInviteDetail(invite: InviteWithHousehold, inviteeUserId: string) {
  return {
    ...serializeInvite(invite),
    household: {
      name: invite.household.name,
      currency: invite.household.currency,
    },
    suggestedShares: await suggestedSharesForInvitee(invite.householdId, inviteeUserId),
  };
}

export async function listPendingInviteDetailsForUser(userId: string) {
  const items = await listPendingInvitesForUser(userId);
  return Promise.all(items.map((invite) => serializeInviteDetail(invite, userId)));
}

async function acceptInviteCore(
  inviteeUserId: string,
  invite: HouseholdInvite & { household: { currency: string } },
  shares: ShareBpsInput[],
) {
  assertInviteUsable(invite);

  if (invite.inviteeUserId != null && invite.inviteeUserId !== inviteeUserId) {
    throw new ServiceError("not_found", "Invite not found");
  }

  const invitee = await prisma.user.findUniqueOrThrow({ where: { id: inviteeUserId } });

  if (!invitee.currency || invitee.currency !== invite.household.currency) {
    throw new ServiceError("conflict", "Personal currency must match the household currency");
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
      where: { id: invite.id },
      data: {
        status: "accepted",
        respondedAt: now,
        inviteeUserId,
      },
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

    await tx.user.update({
      where: { id: inviteeUserId },
      data: { lastUsedHouseholdId: invite.householdId },
    });

    return {
      inviteId: invite.id,
      householdId: invite.householdId,
      splitRatioVersionId: version.id,
    };
  });
}

export type CreateInviteInput =
  | { email: string; inviteeUserId?: undefined }
  | { inviteeUserId: string; email?: undefined };

async function assertNotActiveMember(householdId: string, userId: string) {
  const existingMember = await prisma.householdMembership.findFirst({
    where: { householdId, userId, status: "active" },
  });
  if (existingMember) {
    throw new ServiceError("conflict", "User is already a household member");
  }
}

async function createInviteRecord(params: {
  householdId: string;
  inviterUserId: string;
  inviteeEmail: string | null;
  inviteeUserId: string | null;
  sendEmailTo?: string;
  householdName: string;
}) {
  const pendingWhere =
    params.inviteeUserId != null
      ? { householdId: params.householdId, inviteeUserId: params.inviteeUserId, status: "pending" as const }
      : {
          householdId: params.householdId,
          inviteeEmail: params.inviteeEmail!,
          status: "pending" as const,
        };

  const pending = await prisma.householdInvite.findFirst({ where: pendingWhere });
  if (pending && !isInviteExpired(pending)) {
    return { invite: serializeInvite(pending), inviteToken: null as string | null };
  }

  const rawToken = generateInviteToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

  const invite = await prisma.householdInvite.create({
    data: {
      householdId: params.householdId,
      inviterUserId: params.inviterUserId,
      inviteeEmail: params.inviteeEmail,
      inviteeUserId: params.inviteeUserId,
      tokenHash,
      expiresAt,
      status: "pending",
      emailLastStatus: params.sendEmailTo ? "pending" : "logged",
    },
  });

  const link = `${inviteBaseUrl()}/invites/${rawToken}`;
  if (params.sendEmailTo) {
    const mailResult = await sendMail({
      to: params.sendEmailTo,
      subject: `You're invited to join ${params.householdName} on Tracker`,
      text: `You've been invited to join the household "${params.householdName}". Open this link to accept (expires in 7 days): ${link}`,
      html: buildInviteEmailHtml(params.householdName, link),
    });
    await prisma.householdInvite.update({
      where: { id: invite.id },
      data: {
        emailLastStatus: mailResult.status,
        emailLastError: mailResult.error ?? null,
      },
    });
  }

  const refreshed = await prisma.householdInvite.findUniqueOrThrow({ where: { id: invite.id } });
  return { invite: serializeInvite(refreshed), inviteToken: rawToken };
}

/** Create invite by e-mail (token link) or by existing user id (pending list + optional mail). */
export async function createInvite(
  inviterUserId: string,
  householdId: string,
  input: string | CreateInviteInput,
) {
  const household = await getHouseholdForMember(inviterUserId, householdId);
  const parsed: CreateInviteInput =
    typeof input === "string" ? { email: input } : input;

  if ("inviteeUserId" in parsed && parsed.inviteeUserId) {
    const inviteeUserId = parsed.inviteeUserId.trim();
    if (!inviteeUserId) {
      throw new ServiceError("validation_error", "inviteeUserId is required");
    }
    if (inviteeUserId === inviterUserId) {
      throw new ServiceError("validation_error", "Cannot invite yourself");
    }
    const invitee = await prisma.user.findUnique({ where: { id: inviteeUserId } });
    if (!invitee) {
      throw new ServiceError("not_found", "User not found");
    }
    await assertNotActiveMember(householdId, inviteeUserId);
    const email = invitee.email?.trim().toLowerCase() || null;
    const result = await createInviteRecord({
      householdId,
      inviterUserId,
      inviteeEmail: email,
      inviteeUserId,
      sendEmailTo: email ?? undefined,
      householdName: household.name,
    });
    return { ...result.invite, inviteToken: result.inviteToken };
  }

  const email = ("email" in parsed ? parsed.email : "")?.trim().toLowerCase() ?? "";
  if (!email) {
    throw new ServiceError("validation_error", "Email or inviteeUserId is required");
  }

  const inviter = await prisma.user.findUniqueOrThrow({ where: { id: inviterUserId } });
  if (inviter.email?.toLowerCase() === email) {
    throw new ServiceError("validation_error", "Cannot invite yourself");
  }

  const invitee = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
  });
  if (invitee) {
    await assertNotActiveMember(householdId, invitee.id);
  }

  const result = await createInviteRecord({
    householdId,
    inviterUserId,
    inviteeEmail: email,
    inviteeUserId: invitee?.id ?? null,
    sendEmailTo: email,
    householdName: household.name,
  });
  return { ...result.invite, inviteToken: result.inviteToken };
}

export async function getInviteByToken(rawToken: string, inviteeUserId: string) {
  const tokenHash = hashToken(rawToken);
  const invite = await prisma.householdInvite.findUnique({
    where: { tokenHash },
    include: { household: true },
  });
  if (!invite) {
    throw new ServiceError("not_found", "Invite not found");
  }
  assertInviteUsable(invite);
  await assertTokenInviteAccessible(inviteeUserId, invite);
  return serializeInviteDetail(invite, inviteeUserId);
}

export async function getInviteDetailForUser(userId: string, inviteId: string) {
  const invite = await prisma.householdInvite.findUnique({
    where: { id: inviteId },
    include: { household: true },
  });
  if (!invite) {
    throw new ServiceError("not_found", "Invite not found");
  }
  await requireBoundInvitee(userId, invite);
  assertInviteUsable(invite);
  return serializeInviteDetail(invite, userId);
}

export async function acceptInviteByToken(
  inviteeUserId: string,
  rawToken: string,
  shares: ShareBpsInput[],
) {
  const tokenHash = hashToken(rawToken);
  const invite = await prisma.householdInvite.findUnique({
    where: { tokenHash },
    include: { household: true },
  });
  if (!invite) {
    throw new ServiceError("not_found", "Invite not found");
  }
  await assertTokenInviteAccessible(inviteeUserId, invite);
  return acceptInviteCore(inviteeUserId, invite, shares);
}

/** Pending invites only when the invite is pre-bound to this user (no e-mail oracle). */
export async function listPendingInvitesForUser(userId: string) {
  return prisma.householdInvite.findMany({
    where: {
      status: "pending",
      inviteeUserId: userId,
      AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }],
    },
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
  if (!invite) {
    throw new ServiceError("not_found", "Invite not found");
  }

  await requireBoundInvitee(inviteeUserId, invite);
  return acceptInviteCore(inviteeUserId, invite, shares);
}

export async function declineInvite(inviteeUserId: string, inviteId: string) {
  const invite = await prisma.householdInvite.findUnique({ where: { id: inviteId } });
  if (!invite) {
    throw new ServiceError("not_found", "Invite not found");
  }

  await requireBoundInvitee(inviteeUserId, invite);
  if (invite.status !== "pending") {
    throw new ServiceError("conflict", "Invite is not pending");
  }
  return prisma.householdInvite.update({
    where: { id: inviteId },
    data: { status: "declined", respondedAt: new Date() },
  });
}

export function serializeInvite(invite: HouseholdInvite) {
  return {
    id: invite.id,
    householdId: invite.householdId,
    inviteeEmail: invite.inviteeEmail,
    status: invite.status,
    expiresAt: invite.expiresAt?.toISOString() ?? null,
    emailLastStatus: invite.emailLastStatus,
  };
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
