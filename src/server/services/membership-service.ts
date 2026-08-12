import { prisma } from "@/src/server/db/prisma";
import { ServiceError } from "@/src/server/api/service-error";
import { getHouseholdForMember } from "@/src/server/services/household-service";
import { utcMonthRange } from "@/src/server/api/serialize";

/**
 * Months (UTC YYYY-MM) where the member has non-voided household transactions
 * that are not covered by an active settlement.
 */
export async function unsettledMonthsForMember(
  householdId: string,
  memberUserId: string,
): Promise<string[]> {
  const txs = await prisma.transaction.findMany({
    where: {
      householdId,
      userId: memberUserId,
      voidedAt: null,
      type: { in: ["income", "expense"] },
    },
    select: { effectiveAt: true },
  });

  const months = new Set<string>();
  for (const tx of txs) {
    const y = tx.effectiveAt.getUTCFullYear();
    const m = String(tx.effectiveAt.getUTCMonth() + 1).padStart(2, "0");
    months.add(`${y}-${m}`);
  }

  const unsettled: string[] = [];
  for (const yearMonth of [...months].sort()) {
    const active = await prisma.settlement.findFirst({
      where: { householdId, yearMonth, status: "active" },
    });
    if (!active) {
      unsettled.push(yearMonth);
    }
  }
  return unsettled;
}

export async function removeHouseholdMember(
  actorUserId: string,
  householdId: string,
  targetUserId: string,
) {
  await getHouseholdForMember(actorUserId, householdId);

  const membership = await prisma.householdMembership.findFirst({
    where: { householdId, userId: targetUserId, status: "active" },
  });
  if (!membership) {
    throw new ServiceError("not_found", "Member not found");
  }

  const unsettled = await unsettledMonthsForMember(householdId, targetUserId);
  if (unsettled.length > 0) {
    throw new ServiceError(
      "conflict",
      `Cannot leave until months are settled: ${unsettled.join(", ")}`,
    );
  }

  const activeCount = await prisma.householdMembership.count({
    where: { householdId, status: "active" },
  });
  if (activeCount <= 1) {
    throw new ServiceError("conflict", "Cannot remove the last active household member");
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

    return updated;
  });
}

/** Exported for tests that need month range helpers. */
export { utcMonthRange };
