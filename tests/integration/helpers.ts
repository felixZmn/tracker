/**
 * Shared DB helpers for integration tests. Requires DATABASE_URL + migrated schema.
 */
import { prisma } from "@/src/server/db/prisma";
import { upsertUserOnLogin } from "@/src/server/services/user-service";
import { setUserCurrency } from "@/src/server/services/currency-service";
import { createAccount } from "@/src/server/services/account-service";
import { createCategory } from "@/src/server/services/category-service";

export async function createTestUser(suffix: string) {
  const user = await upsertUserOnLogin({
    oidcSubject: `test-issuer|${suffix}-${Date.now()}-${Math.random()}`,
    email: `${suffix}@example.com`,
    displayName: `Test ${suffix}`,
  });
  await setUserCurrency(user.id, "EUR");
  const refreshed = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  const account = await createAccount(refreshed.id, {
    name: "Checking",
    isDefault: true,
  });
  const incomeCat = await createCategory(refreshed.id, {
    name: "Salary",
    kind: "income",
  });
  const expenseCat = await createCategory(refreshed.id, {
    name: "Food",
    kind: "expense",
  });
  return { user: refreshed, account, incomeCat, expenseCat };
}

export async function cleanupUser(userId: string) {
  const memberships = await prisma.householdMembership.findMany({
    where: { userId },
    select: { householdId: true },
  });
  const householdIds = [...new Set(memberships.map((m) => m.householdId))];

  const recurringOwned = await prisma.recurringDefinition.findMany({
    where: {
      OR: [{ userId }, { createdByUserId: userId }, { updatedByUserId: userId }],
    },
    select: { id: true },
  });
  const defIds = recurringOwned.map((d) => d.id);

  await prisma.recurringOccurrence.deleteMany({
    where: {
      transaction: {
        OR: [{ userId }, { createdByUserId: userId }, { updatedByUserId: userId }],
      },
    },
  });

  if (defIds.length) {
    await prisma.recurringOccurrence.deleteMany({
      where: { definitionId: { in: defIds } },
    });
    await prisma.recurringDefinition.deleteMany({
      where: { id: { in: defIds } },
    });
  }

  await prisma.transaction.deleteMany({
    where: {
      OR: [{ userId }, { createdByUserId: userId }, { updatedByUserId: userId }],
    },
  });

  for (const householdId of householdIds) {
    await prisma.transaction.deleteMany({ where: { householdId } });
    await prisma.settlementTransfer.deleteMany({
      where: { settlement: { householdId } },
    });
    await prisma.settlement.deleteMany({ where: { householdId } });
    await prisma.splitRatioShare.deleteMany({
      where: { version: { householdId } },
    });
    await prisma.splitRatioVersion.deleteMany({ where: { householdId } });
    await prisma.householdInvite.deleteMany({ where: { householdId } });
    await prisma.recurringDefinition.deleteMany({ where: { householdId } });
    await prisma.householdMembership.deleteMany({ where: { householdId } });
    await prisma.household.deleteMany({ where: { id: householdId } });
  }

  await prisma.householdInvite.deleteMany({
    where: { OR: [{ inviteeUserId: userId }, { inviterUserId: userId }] },
  });
  await prisma.account.deleteMany({ where: { userId } });
  await prisma.category.deleteMany({ where: { userId } });
  await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
}
