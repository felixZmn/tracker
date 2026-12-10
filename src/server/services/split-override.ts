import type { Prisma } from "@/src/generated/prisma/client";
import { ServiceError } from "@/src/server/api/service-error";
import { assertSharesSumToTotal, type ShareInput } from "@/src/server/domain/split";
import { prisma } from "@/src/server/db/prisma";

export type OverrideShare = ShareInput;

type DbClient = Prisma.TransactionClient | typeof prisma;

/** Dual-write JSON override into normalized TransactionSplitShare rows. */
export async function replaceTransactionSplitShares(
  db: DbClient,
  transactionId: string,
  householdId: string | null,
  shares: OverrideShare[] | null | undefined,
): Promise<void> {
  await db.transactionSplitShare.deleteMany({ where: { transactionId } });
  if (!householdId || !shares?.length) return;
  await db.transactionSplitShare.createMany({
    data: shares.map((s) => ({
      transactionId,
      householdId,
      userId: s.userId,
      shareBps: s.shareBps,
    })),
  });
}

/** Dual-write JSON override into normalized RecurringDefinitionSplitShare rows. */
export async function replaceRecurringSplitShares(
  db: DbClient,
  definitionId: string,
  householdId: string | null,
  shares: OverrideShare[] | null | undefined,
): Promise<void> {
  await db.recurringDefinitionSplitShare.deleteMany({ where: { definitionId } });
  if (!householdId || !shares?.length) return;
  await db.recurringDefinitionSplitShare.createMany({
    data: shares.map((s) => ({
      definitionId,
      householdId,
      userId: s.userId,
      shareBps: s.shareBps,
    })),
  });
}

/**
 * Validate a client-supplied split override: sum/non-neg, unique user ids,
 * and every userId must be an active member of the household.
 * Errors are generic so callers cannot probe whether an id exists.
 */
export async function assertSplitOverrideValid(
  householdId: string,
  shares: OverrideShare[],
  db: DbClient = prisma,
): Promise<void> {
  if (shares.length === 0 || shares.length > 50) {
    throw new ServiceError("validation_error", "splitOverride must contain 1–50 shares");
  }
  const ids = shares.map((s) => s.userId);
  if (ids.some((id) => typeof id !== "string" || id.length === 0)) {
    throw new ServiceError(
      "validation_error",
      "splitOverride must only name active household members",
    );
  }
  if (new Set(ids).size !== ids.length) {
    throw new ServiceError("validation_error", "splitOverride contains duplicate users");
  }
  try {
    assertSharesSumToTotal(shares);
  } catch (e) {
    throw new ServiceError(
      "validation_error",
      e instanceof Error ? e.message : "Invalid split override",
    );
  }
  const active = await db.householdMembership.findMany({
    where: { householdId, status: "active", userId: { in: ids } },
    select: { userId: true },
  });
  if (active.length !== ids.length) {
    throw new ServiceError(
      "validation_error",
      "splitOverride must only name active household members",
    );
  }
}

/**
 * Fail closed when settlement / who-owes references a user who was never a
 * member of the household (any membership status is allowed for former members).
 */
export async function assertReferencedUsersAreHouseholdMembers(
  householdId: string,
  userIds: Iterable<string>,
  db: DbClient = prisma,
): Promise<void> {
  const ids = [...new Set([...userIds].filter(Boolean))];
  if (ids.length === 0) return;
  const members = await db.householdMembership.findMany({
    where: { householdId, userId: { in: ids } },
    select: { userId: true },
  });
  if (members.length !== ids.length) {
    throw new ServiceError(
      "validation_error",
      "Household data references a non-member; contact support",
    );
  }
}
