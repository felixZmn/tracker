import NextAuth from "next-auth";
import { authConfig } from "@/src/server/auth/auth.config";
import { resolveAuthEnv } from "@/src/server/auth/env";
import {
  findUserByOidcSubject,
  upsertUserOnLogin,
} from "@/src/server/services/user-service";

/**
 * Auth.js (NextAuth v5) — OIDC-only. No credentials / password provider.
 * Configure AUTH_OIDC_* in .env (see .env.example).
 *
 * AUTH_DEV_USER is optional documentation for integration tests that mock
 * sessions; it does NOT enable a Credentials provider — Auth.js remains OIDC-only.
 */
const authEnv = resolveAuthEnv();

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  secret: authEnv.secret,
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, account, profile }) {
      const isFreshSignIn = account?.provider === "oidc" && Boolean(profile?.sub);

      if (isFreshSignIn && profile?.sub) {
        // Prefer live env so issuer matches the running pod (not a build-time placeholder).
        const issuer =
          process.env.AUTH_OIDC_ISSUER?.trim() || authEnv.oidcIssuer;
        token.oidcSubject = `${issuer}|${profile.sub}`;
        const email =
          typeof profile.email === "string" ? profile.email : undefined;
        const displayName =
          typeof profile.name === "string"
            ? profile.name
            : typeof profile.preferred_username === "string"
              ? profile.preferred_username
              : undefined;
        if (email) {
          token.email = email;
        }
        if (displayName) {
          token.name = displayName;
        }
      }

      const oidcSubject =
        typeof token.oidcSubject === "string" ? token.oidcSubject : "";
      if (!oidcSubject) {
        return token;
      }

      try {
        if (isFreshSignIn) {
          const user = await upsertUserOnLogin({
            oidcSubject,
            email: typeof token.email === "string" ? token.email : null,
            displayName: typeof token.name === "string" ? token.name : null,
          });
          token.userId = user.id;
          delete token.error;
        } else {
          // Refresh: never auto-recreate a missing/deleted user from a JWT.
          const user = await findUserByOidcSubject(oidcSubject);
          if (!user) {
            delete token.userId;
            token.error = "UserMissing";
          } else {
            token.userId = user.id;
            delete token.error;
          }
        }
      } catch (err) {
        const cause =
          err &&
          typeof err === "object" &&
          "meta" in err &&
          (err as { meta?: { driverAdapterError?: { cause?: unknown } } }).meta
            ?.driverAdapterError?.cause;
        console.error("Failed to link user on login/refresh", err);
        if (cause) {
          console.error("Prisma driver adapter cause", cause);
        }
        delete token.userId;
        token.error = isFreshSignIn ? "UpsertUser" : "UserMissing";
      }

      return token;
    },
    async session({ session, token }) {
      if (token.error === "UpsertUser" || token.error === "UserMissing") {
        return { ...session, user: undefined, error: token.error };
      }

      // Only treat the session as signed-in when a DB user was linked.
      if (
        typeof token.userId !== "string" ||
        typeof token.oidcSubject !== "string" ||
        !token.oidcSubject
      ) {
        return { ...session, user: undefined };
      }

      if (session.user) {
        session.user.oidcSubject = token.oidcSubject;
        session.user.id = token.userId;
      }
      return session;
    },
  },
});
