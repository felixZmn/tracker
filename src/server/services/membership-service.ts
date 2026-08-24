import { prisma } from "@/src/server/db/prisma";
import { ServiceError } from "@/src/server/api/service-error";
import {
  assertShareBpsTotal,
  getEffectiveShares,
  getHouseholdForMember,
  type ShareBpsInput,
} from "@/src/server/services/household-service";
import { scaleRemainingShares } from "@/src/server/domain/split";
import { utcMonthRange } from "@/src/server/api/serialize";

function parseOverride(raw: unknown): ShareBpsInput[] | null {
  if (!raw || !Array.isArray(raw)) return null;
  return raw.map((s) => {
    const row = s as { userId: string; shareBps: number };
    return { userId: row.userId, shareBps: row.shareBps };
  });
}

function utcYearMonth(at: Date): string {
  const y = at.getUTCFullYear();
  const m = String(at.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/**
 * UTC YYYY-MM months that block leave/remove (FR-010): non-voided household
 * expenses only; block if the month has no active settlement and the member
 * paid an expense or appears in that expense's effective split (including 0%).
 */
export async function unsettledMonthsForMember(
  householdId: string,
  memberUserId: string,
): Promise<string[]> {
  const txs = await prisma.transaction.findMany({
    where: {
      householdId,
      voidedAt: null,
      type: "expense",
    },
    select: { userId: true, effectiveAt: true, splitOverride: true },
  });

  const byMonth = new Map<string, typeof txs>();
  for (const tx of txs) {
    const yearMonth = utcYearMonth(tx.effectiveAt);
    const list = byMonth.get(yearMonth) ?? [];
    list.push(tx);
    byMonth.set(yearMonth, list);
  }

  const unsettled: string[] = [];
  for (const yearMonth of [...byMonth.keys()].sort()) {
    const active = await prisma.settlement.findFirst({
      where: { householdId, yearMonth, status: "active" },
    });
    if (active) continue;

    let blocks = false;
    for (const tx of byMonth.get(yearMonth) ?? []) {
      if (tx.userId === memberUserId) {
        blocks = true;
        break;
      }
      const shares =
        parseOverride(tx.splitOverride) ??
        (await getEffectiveShares(householdId, tx.effectiveAt));
      if (shares.some((s) => s.userId === memberUserId)) {
        blocks = true;
        break;
      }
    }
    if (blocks) unsettled.push(yearMonth);
  }
  return unsettled;
}

/**
 * Remove (or self-leave) an active household member.
 *
 * Permission model is flat by design: any active household member may remove
 * another member (or themselves). There is no owner/admin role gate.
 */
export async function removeHouseholdMember(
  actorUserId: string,
  householdId: string,
  targetUserId: string,
  shares?: ShareBpsInput[],
) {
  await getHouseholdForMember(actorUserId, householdId);

  const membership = await prisma.householdMembership.findFirst({
    where: { householdId, userId: targetUserId, status: "active" },
  });
  if (!membership) {
    throw new ServiceError("not_found", "Member not found");
  }

  const activeCount = await prisma.householdMembership.count({
    where: { householdId, status: "active" },
  });
  if (activeCount <= 1) {
    throw new ServiceError("conflict", "Cannot remove the last active household member");
  }

  const unsettled = await unsettledMonthsForMember(householdId, targetUserId);
  if (unsettled.length > 0) {
    throw new ServiceError(
      "conflict",
      `Cannot leave until months are settled: ${unsettled.join(", ")}`,
    );
  }

  return prisma.$transaction(async (db) => {
    const updated = await db.householdMembership.update({
      where: { id: membership.id },
      data: { status: "left", leftAt: new Date() },
    });

    await db.recurringDefinition.updateMany({
      where: {
        householdId,
        userId: targetUserId,
        deletedAt: null,
        active: true,
      },
      data: { active: false, updatedByUserId: actorUserId },
    });

    const remaining = await db.householdMembership.findMany({
      where: { householdId, status: "active" },
    });
    const remainingIds = remaining.map((m) => m.userId);
    if (remainingIds.length === 0) {
      throw new ServiceError("conflict", "Cannot remove the last active household member");
    }
    const remainingSet = new Set(remainingIds);

    let nextShares: ShareBpsInput[];
    if (shares?.length) {
      try {
        assertShareBpsTotal(shares);
      } catch (e) {
        throw e instanceof ServiceError
          ? e
          : new ServiceError("validation_error", "shareBps must sum to 10000");
      }
      const shareIds = new Set(shares.map((s) => s.userId));
      if (
        shareIds.size !== remainingSet.size ||
        remainingIds.some((id) => !shareIds.has(id))
      ) {
        throw new ServiceError(
          "validation_error",
          "Replacement split must include exactly the remaining members",
        );
      }
      nextShares = shares.map((s) => ({ userId: s.userId, shareBps: s.shareBps }));
    } else {
      const current = await db.splitRatioVersion.findFirst({
        where: { householdId, effectiveTo: null },
        include: { shares: true },
      });
      const prior = remainingIds.map((id) => ({
        userId: id,
        shareBps: current?.shares.find((s) => s.userId === id)?.shareBps ?? 0,
      }));
      nextShares = scaleRemainingShares(prior);
    }

    const now = new Date();
    await db.splitRatioVersion.updateMany({
      where: { householdId, effectiveTo: null },
      data: { effectiveTo: now },
    });
    await db.splitRatioVersion.create({
      data: {
        householdId,
        effectiveFrom: now,
        createdByUserId: actorUserId,
        shares: {
          create: nextShares.map((s) => ({
            userId: s.userId,
            shareBps: s.shareBps,
          })),
        },
      },
    });

    return updated;
  });
}

/** Exported for tests that need month range helpers. */
export { utcMonthRange };
