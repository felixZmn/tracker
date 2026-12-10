import type { Household, Prisma } from "@/src/generated/prisma/client";
import { prisma } from "@/src/server/db/prisma";
import { sanitizeText } from "@/src/server/api/sanitize";
import { ServiceError } from "@/src/server/api/service-error";
import { SHARE_BPS_TOTAL } from "@/src/server/domain/split";
import { CurrencyCodeSchema } from "@/src/lib/schemas";
import { currentUtcYearMonth, utcMonthRange } from "@/src/server/api/serialize";
import { setUserCurrency } from "@/src/server/services/currency-service";

export async function listHouseholdsForUser(userId: string) {
  const memberships = await prisma.householdMembership.findMany({
    where: { userId, status: "active" },
    include: { household: true },
    orderBy: { joinedAt: "desc" },
  });
  return memberships.map((m) => m.household);
}

export async function getHouseholdForMember(
  userId: string,
  householdId: string,
): Promise<Household> {
  const membership = await prisma.householdMembership.findFirst({
    where: { householdId, userId, status: "active" },
    include: { household: true },
  });
  if (!membership) {
    throw new ServiceError("forbidden", "You do not have access to this household");
  }
  return membership.household;
}

export async function touchLastUsedHousehold(userId: string, householdId: string): Promise<void> {
  const membership = await prisma.householdMembership.findFirst({
    where: { householdId, userId, status: "active" },
    select: { id: true },
  });
  if (!membership) {
    return;
  }
  await prisma.user.update({
    where: { id: userId },
    data: { lastUsedHouseholdId: householdId },
  });
}

export async function createHousehold(
  userId: string,
  input: { name: string; currency: string },
): Promise<Household> {
  let user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const currency = CurrencyCodeSchema.parse(input.currency);
  // Fresh users often create a household before visiting Settings — adopt the
  // household currency as personal currency while it is still unlocked.
  if (!user.currency) {
    user = await setUserCurrency(userId, currency);
  }
  if (user.currency !== currency) {
    throw new ServiceError(
      "validation_error",
      "Household currency must match your personal currency",
    );
  }

  const name = sanitizeText(input.name, { maxLength: 120 });
  const now = new Date();
  // Cover the whole UTC creation month so mid-month household setup still
  // accepts August (etc.) transactions dated earlier in that month.
  const initialSplitFrom = utcMonthRange(currentUtcYearMonth(now)).start;

  return prisma.$transaction(async (tx) => {
    const household = await tx.household.create({
      data: {
        name,
        currency,
        createdByUserId: userId,
      },
    });

    await tx.householdMembership.create({
      data: {
        householdId: household.id,
        userId,
        status: "active",
        joinedAt: now,
      },
    });

    const version = await tx.splitRatioVersion.create({
      data: {
        householdId: household.id,
        effectiveFrom: initialSplitFrom,
        createdByUserId: userId,
      },
    });

    await tx.splitRatioShare.create({
      data: {
        splitRatioVersionId: version.id,
        userId,
        shareBps: SHARE_BPS_TOTAL,
      },
    });

    await tx.user.update({
      where: { id: userId },
      data: { lastUsedHouseholdId: household.id },
    });

    return household;
  });
}

export type ShareBpsInput = { userId: string; shareBps: number; label?: string };

export function householdMemberLabel(
  user:
    | {
        displayName?: string | null;
        email?: string | null;
      }
    | null
    | undefined,
): string {
  const name = user?.displayName?.trim();
  if (name) return name;
  const email = user?.email?.trim();
  if (email) return email;
  return "Member";
}

export type HouseholdRosterMember = {
  userId: string;
  displayName: string | null;
  label: string;
  shareBps: number;
};

export type HouseholdRosterPendingInvite = {
  id: string;
  inviteeEmail: string | null;
  inviteeLabel: string | null;
  expiresAt: Date | null;
};

export type HouseholdRoster = {
  items: HouseholdRosterMember[];
  pendingInvites: HouseholdRosterPendingInvite[];
};

export async function listHouseholdRoster(
  userId: string,
  householdId: string,
): Promise<HouseholdRoster> {
  await getHouseholdForMember(userId, householdId);

  const [memberships, currentVersion, pendingInvites] = await Promise.all([
    prisma.householdMembership.findMany({
      where: { householdId, status: "active" },
      include: {
        user: { select: { id: true, displayName: true, email: true } },
      },
      orderBy: { joinedAt: "asc" },
    }),
    prisma.splitRatioVersion.findFirst({
      where: { householdId, effectiveTo: null },
      include: { shares: true },
    }),
    prisma.householdInvite.findMany({
      where: {
        householdId,
        status: "pending",
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      include: {
        invitee: { select: { displayName: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const shareByUser = new Map((currentVersion?.shares ?? []).map((s) => [s.userId, s.shareBps]));

  return {
    items: memberships.map((m) => ({
      userId: m.userId,
      displayName: m.user.displayName,
      label: householdMemberLabel(m.user),
      shareBps: shareByUser.get(m.userId) ?? 0,
    })),
    pendingInvites: pendingInvites.map((p) => ({
      id: p.id,
      inviteeEmail: p.inviteeEmail,
      inviteeLabel:
        p.inviteeEmail ??
        p.invitee?.displayName?.trim() ??
        p.invitee?.email ??
        (p.inviteeUserId ? "Invited member" : null),
      expiresAt: p.expiresAt,
    })),
  };
}

export function assertShareBpsTotal(shares: ShareBpsInput[]) {
  const sum = shares.reduce((a, s) => a + s.shareBps, 0);
  if (sum !== SHARE_BPS_TOTAL) {
    throw new ServiceError(
      "validation_error",
      `shareBps must sum to ${SHARE_BPS_TOTAL}, got ${sum}`,
    );
  }
  for (const s of shares) {
    if (!Number.isInteger(s.shareBps) || s.shareBps < 0) {
      throw new ServiceError("validation_error", "shareBps must be a non-negative integer");
    }
  }
}

/**
 * Create a new effective split-ratio version for a household.
 *
 * Permission model is flat by design: any active household member may change
 * split ratios. There is no owner/admin role gate.
 */
export async function createSplitRatioVersion(
  actorUserId: string,
  householdId: string,
  shares: ShareBpsInput[],
  effectiveFrom?: Date,
): Promise<{
  id: string;
  householdId: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  shares: ShareBpsInput[];
}> {
  await getHouseholdForMember(actorUserId, householdId);
  assertShareBpsTotal(shares);

  const activeMembers = await prisma.householdMembership.findMany({
    where: { householdId, status: "active" },
  });
  const activeIds = new Set(activeMembers.map((m) => m.userId));
  for (const s of shares) {
    if (!activeIds.has(s.userId)) {
      throw new ServiceError(
        "validation_error",
        "Split must include exactly all active members",
      );
    }
  }
  if (shares.length !== activeIds.size) {
    throw new ServiceError("validation_error", "Split must include exactly all active members");
  }

  const from = effectiveFrom ?? new Date();

  const lastSettled = await prisma.settlement.findFirst({
    where: { householdId, status: { in: ["active", "stale"] } },
    orderBy: { yearMonth: "desc" },
  });
  if (lastSettled) {
    const { end: settledMonthEnd } = utcMonthRange(lastSettled.yearMonth);
    if (from.getTime() < settledMonthEnd.getTime()) {
      throw new ServiceError(
        "validation_error",
        "Split ratios cannot change for a month that already has a settlement",
      );
    }
  }

  return prisma.$transaction(async (tx) => {
    await tx.splitRatioVersion.updateMany({
      where: { householdId, effectiveTo: null },
      data: { effectiveTo: from },
    });

    const version = await tx.splitRatioVersion.create({
      data: {
        householdId,
        effectiveFrom: from,
        createdByUserId: actorUserId,
        shares: {
          create: shares.map((s) => ({
            userId: s.userId,
            shareBps: s.shareBps,
          })),
        },
      },
      include: { shares: true },
    });

    return {
      id: version.id,
      householdId: version.householdId,
      effectiveFrom: version.effectiveFrom,
      effectiveTo: version.effectiveTo,
      shares: version.shares.map((s) => ({
        userId: s.userId,
        shareBps: s.shareBps,
      })),
    };
  });
}

export async function listSplitRatioVersions(userId: string, householdId: string) {
  await getHouseholdForMember(userId, householdId);
  const versions = await prisma.splitRatioVersion.findMany({
    where: { householdId },
    include: { shares: true },
    orderBy: { effectiveFrom: "desc" },
  });
  const userIds = [...new Set(versions.flatMap((v) => v.shares.map((s) => s.userId)))];
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, displayName: true, email: true },
      })
    : [];
  const userById = new Map(users.map((u) => [u.id, u]));
  return versions.map((v) => ({
    id: v.id,
    householdId: v.householdId,
    effectiveFrom: v.effectiveFrom,
    effectiveTo: v.effectiveTo,
    shares: v.shares.map((s) => ({
      userId: s.userId,
      shareBps: s.shareBps,
      label: householdMemberLabel(userById.get(s.userId)),
    })),
  }));
}

/**
 * Write-path helper: backdate the earliest split version when `at` falls before
 * any coverage (CSV imports / historical household tags). Must not be called
 * from read-only paths — use getEffectiveShares for reads.
 */
export async function ensureSplitCoversDate(
  householdId: string,
  at: Date,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<void> {
  const earliest = await tx.splitRatioVersion.findFirst({
    where: { householdId },
    orderBy: { effectiveFrom: "asc" },
  });
  if (!earliest) {
    throw new ServiceError("validation_error", "No split ratio in effect for this date");
  }
  if (earliest.effectiveFrom.getTime() <= at.getTime()) {
    return;
  }
  const coverFrom = utcMonthRange(currentUtcYearMonth(at)).start;
  if (coverFrom.getTime() >= earliest.effectiveFrom.getTime()) {
    return;
  }

  const lastSettled = await tx.settlement.findFirst({
    where: { householdId, status: { in: ["active", "stale"] } },
    orderBy: { yearMonth: "desc" },
  });
  if (lastSettled) {
    const { end: settledMonthEnd } = utcMonthRange(lastSettled.yearMonth);
    if (coverFrom.getTime() < settledMonthEnd.getTime()) {
      throw new ServiceError(
        "validation_error",
        "Cannot extend split coverage into a settled month",
      );
    }
  }

  await tx.splitRatioVersion.update({
    where: { id: earliest.id },
    data: { effectiveFrom: coverFrom },
  });
}

export async function getEffectiveShares(
  householdId: string,
  at: Date,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<ShareBpsInput[]> {
  const version = await tx.splitRatioVersion.findFirst({
    where: {
      householdId,
      effectiveFrom: { lte: at },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: at } }],
    },
    include: { shares: true },
    orderBy: { effectiveFrom: "desc" },
  });
  if (!version) {
    throw new ServiceError("validation_error", "No split ratio in effect for this date");
  }
  return version.shares.map((s) => ({ userId: s.userId, shareBps: s.shareBps }));
}
