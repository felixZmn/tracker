import { prisma } from "@/src/server/db/prisma";
import { ServiceError } from "@/src/server/api/service-error";

export type SharedListTxFields = {
  userId: string;
  householdId: string | null;
  createdViaProxy: boolean;
  /** Transaction type — co-member shared-list mutate is expense-only (FR-004). */
  type: string;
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
 * Shared-list mutate (FR-004): owner of untagged rows always; owner of
 * household-tagged rows only while still an active member; co-members only for
 * expenses that are household-tagged or proxy-created.
 */
export async function canSharedListMutateTransaction(
  actorUserId: string,
  tx: SharedListTxFields,
): Promise<boolean> {
  if (actorUserId === tx.userId) {
    if (!tx.householdId) return true;
    const membership = await prisma.householdMembership.findFirst({
      where: {
        householdId: tx.householdId,
        userId: actorUserId,
        status: "active",
      },
    });
    return membership != null;
  }

  // FR-004: co-member shared-list mutate is expense-only.
  if (tx.type !== "expense") {
    return false;
  }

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
