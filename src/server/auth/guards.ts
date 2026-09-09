import { prisma } from "@/src/server/db/prisma";
import { AuthError, requireUser } from "@/src/server/auth/session";
import type { User } from "@/src/generated/prisma/client";

/**
 * Require the current user to be an active member of the household.
 */
export async function requireHouseholdMember(householdId: string): Promise<{
  user: User;
  membershipId: string;
}> {
  const user = await requireUser();
  const membership = await prisma.householdMembership.findFirst({
    where: {
      householdId,
      userId: user.id,
      status: "active",
    },
  });
  if (!membership) {
    throw new AuthError("You do not have access to this household", "forbidden");
  }
  return { user, membershipId: membership.id };
}

/**
 * Require that `resourceUserId` matches the current user (personal ownership).
 */
export async function requireOwner(resourceUserId: string): Promise<User> {
  const user = await requireUser();
  if (user.id !== resourceUserId) {
    throw new AuthError("You do not have access to this resource", "forbidden");
  }
  return user;
}
