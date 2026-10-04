import { prisma } from "@/src/server/db/prisma";
import { ServiceError } from "@/src/server/api/service-error";

export type SharedListTxFields = {
  userId: string;
  householdId: string | null;
  createdViaProxy: boolean;
};

/** Both users must be active members of the same given household. */
export async function assertActiveCoMembers(
  actorUserId: string,
  ownerUserId: string,
  householdId: string,
): Promise<void> {
  const [actor, owner] = await Promise.all([
    prisma.householdMembership.findFirst({
      where: { householdId, userId: actorUserId, status: "active" },
    }),
    prisma.householdMembership.findFirst({
      where: { householdId, userId: ownerUserId, status: "active" },
    }),
  ]);
  if (!actor || !owner) {
    throw new ServiceError("forbidden", "Not active co-members of this household");
  }
}

/** True if actor and owner share at least one active household. */
export async function shareActiveHousehold(
  actorUserId: string,
  ownerUserId: string,
): Promise<boolean> {
  if (actorUserId === ownerUserId) return true;
  const actorMemberships = await prisma.householdMembership.findMany({
    where: { userId: actorUserId, status: "active" },
    select: { householdId: true },
  });
  if (actorMemberships.length === 0) return false;
  const overlap = await prisma.householdMembership.findFirst({
    where: {
      userId: ownerUserId,
      status: "active",
      householdId: { in: actorMemberships.map((m) => m.householdId) },
    },
  });
  return overlap != null;
}

/**
 * Shared-list mutate (FR-004): owner always; non-owner if co-members of the
 * tagged household, or (untagged + createdViaProxy) co-members of any shared
 * household. When householdId is set, never fall through to a different
 * household's co-membership.
 */
export async function canSharedListMutateTransaction(
  actorUserId: string,
  tx: SharedListTxFields,
): Promise<boolean> {
  if (actorUserId === tx.userId) return true;

  if (tx.householdId) {
    const [actor, owner] = await Promise.all([
      prisma.householdMembership.findFirst({
        where: {
          householdId: tx.householdId,
          userId: actorUserId,
          status: "active",
        },
      }),
      prisma.householdMembership.findFirst({
        where: {
          householdId: tx.householdId,
          userId: tx.userId,
          status: "active",
        },
      }),
    ]);
    return !!(actor && owner);
  }

  if (tx.createdViaProxy) {
    return shareActiveHousehold(actorUserId, tx.userId);
  }

  return false;
}

export async function assertCanSharedListMutate(
  actorUserId: string,
  tx: SharedListTxFields,
): Promise<void> {
  const ok = await canSharedListMutateTransaction(actorUserId, tx);
  if (!ok) {
    throw new ServiceError("forbidden", "Not allowed to mutate this transaction");
  }
}
