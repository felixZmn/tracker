import { auth } from "@/src/server/auth/auth";
import { prisma } from "@/src/server/db/prisma";
import type { User } from "@/src/generated/prisma/client";

export type SessionUser = {
  id: string;
  oidcSubject: string;
  email: string | null;
  name: string | null;
};

export class AuthError extends Error {
  constructor(
    message: string,
    public readonly code: "unauthorized" | "forbidden" = "unauthorized",
  ) {
    super(message);
    this.name = "AuthError";
  }
}

/**
 * Resolve the current Auth.js session. Returns null when unauthenticated.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth();
  if (!session?.user) {
    return null;
  }
  const oidcSubject = session.user.oidcSubject;
  if (!oidcSubject) {
    return null;
  }
  return {
    id: session.user.id ?? "",
    oidcSubject,
    email: session.user.email ?? null,
    name: session.user.name ?? null,
  };
}

/**
 * Require an authenticated session; throws AuthError(unauthorized) otherwise.
 */
export async function requireSession(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new AuthError("Authentication required", "unauthorized");
  }
  return user;
}

/**
 * Require a persisted User row linked to the OIDC subject.
 */
export async function requireUser(): Promise<User> {
  const session = await requireSession();
  const user = await prisma.user.findUnique({
    where: { oidcSubject: session.oidcSubject },
  });
  if (!user) {
    throw new AuthError("Authentication required", "unauthorized");
  }
  return user;
}
