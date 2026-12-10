import { prisma } from "@/src/server/db/prisma";
import type { User } from "@/src/generated/prisma/client";

export type UpsertUserInput = {
  oidcSubject: string;
  email?: string | null;
  displayName?: string | null;
};

/**
 * Soft identity link: upsert User on first successful OIDC login.
 */
export async function upsertUserOnLogin(input: UpsertUserInput): Promise<User> {
  if (!input.oidcSubject || input.oidcSubject.trim().length === 0) {
    throw new Error("oidcSubject is required");
  }

  return prisma.user.upsert({
    where: { oidcSubject: input.oidcSubject },
    create: {
      oidcSubject: input.oidcSubject,
      email: input.email ?? null,
      displayName: input.displayName ?? null,
    },
    update: {
      email: input.email ?? undefined,
      displayName: input.displayName ?? undefined,
    },
  });
}

/** Look up an existing user by OIDC subject without creating/updating. */
export async function findUserByOidcSubject(oidcSubject: string): Promise<User | null> {
  if (!oidcSubject || oidcSubject.trim().length === 0) {
    return null;
  }
  return prisma.user.findUnique({ where: { oidcSubject } });
}
