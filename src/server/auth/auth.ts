import NextAuth from "next-auth";
import { authConfig, oidcIssuer } from "@/src/server/auth/auth.config";
import { upsertUserOnLogin } from "@/src/server/services/user-service";

/**
 * Auth.js (NextAuth v5) — OIDC-only. No credentials / password provider.
 * Configure AUTH_OIDC_* in .env (see .env.example).
 *
 * AUTH_DEV_USER is optional documentation for integration tests that mock
 * sessions; it does NOT enable a Credentials provider — Auth.js remains OIDC-only.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  secret: process.env.AUTH_SECRET ?? "dev-only-change-me",
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, account, profile }) {
      if (account?.provider === "oidc" && profile?.sub) {
        const oidcSubject = `${oidcIssuer}|${profile.sub}`;
        token.oidcSubject = oidcSubject;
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
        try {
          const user = await upsertUserOnLogin({
            oidcSubject,
            email: email ?? null,
            displayName: displayName ?? null,
          });
          token.userId = user.id;
        } catch (err) {
          console.error("Failed to upsert user on login", err);
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.oidcSubject =
          typeof token.oidcSubject === "string" ? token.oidcSubject : "";
        if (typeof token.userId === "string") {
          session.user.id = token.userId;
        } else if (typeof token.sub === "string") {
          session.user.id = token.sub;
        }
      }
      return session;
    },
  },
});
