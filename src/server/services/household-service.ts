import type { Household, Prisma } from "@prisma/client";
import { prisma } from "@/src/server/db/prisma";
import { sanitizeText } from "@/src/server/api/sanitize";
import { ServiceError } from "@/src/server/api/service-error";
import { SHARE_BPS_TOTAL } from "@/src/server/domain/split";
import { CurrencyCodeSchema } from "@/src/lib/schemas";
import {
  currentUtcYearMonth,
  utcMonthRange,
} from "@/src/server/api/serialize";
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

    return household;
  });
}

export type ShareBpsInput = { userId: string; shareBps: number };

export function assertShareBpsTotal(shares: ShareBpsInput[]) {
  const sum = shares.reduce((a, s) => a + s.shareBps, 0);
  if (sum !== SHARE_BPS_TOTAL) {
    throw new ServiceError(
      "validation_error",
      `shareBps must sum to ${SHARE_BPS_TOTAL}, got ${sum}`,
    );
  }
}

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
      throw new ServiceError("validation_error", `User ${s.userId} is not an active member`);
    }
  }
  if (shares.length !== activeIds.size) {
    throw new ServiceError(
      "validation_error",
      "Split must include exactly all active members",
    );
  }

  const from = effectiveFrom ?? new Date();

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
  return versions.map((v) => ({
    id: v.id,
    householdId: v.householdId,
    effectiveFrom: v.effectiveFrom,
    effectiveTo: v.effectiveTo,
    shares: v.shares.map((s) => ({ userId: s.userId, shareBps: s.shareBps })),
  }));
}

/**
 * Backdate the earliest split version when `at` falls before any coverage.
 * Needed for CSV imports / historical household tags after a household was
 * created mid-year (initial split starts at the creation UTC month).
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
    throw new ServiceError(
      "validation_error",
      "No split ratio in effect for this date",
    );
  }
  if (earliest.effectiveFrom.getTime() <= at.getTime()) {
    return;
  }
  const coverFrom = utcMonthRange(currentUtcYearMonth(at)).start;
  if (coverFrom.getTime() >= earliest.effectiveFrom.getTime()) {
    return;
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
  await ensureSplitCoversDate(householdId, at, tx);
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
