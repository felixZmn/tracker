import type { NextAuthConfig } from "next-auth";
import { resolveAuthEnv } from "@/src/server/auth/env";

/**
 * Edge-compatible Auth.js config (no Prisma / Node-only imports).
 * Used by proxy. Full callbacks with user upsert live in auth.ts.
 */
const authEnv = resolveAuthEnv();
const oidcIssuer = authEnv.oidcIssuer;
const authUrl = process.env.AUTH_URL?.trim() ?? "";
const useSecureCookies =
  authUrl.startsWith("https://") ||
  (process.env.NODE_ENV === "production" && !authUrl.startsWith("http://"));

export const authConfig = {
  providers: [
    {
      id: "oidc",
      name: "OIDC",
      type: "oidc",
      issuer: oidcIssuer,
      clientId: authEnv.oidcClientId,
      clientSecret: authEnv.oidcClientSecret,
      ...(authEnv.oidcWellKnown ? { wellKnown: authEnv.oidcWellKnown } : {}),
      authorization: {
        params: {
          scope: "openid email profile",
        },
      },
      profile(profile) {
        return {
          id: profile.sub,
          name: profile.name ?? profile.preferred_username ?? null,
          email: profile.email ?? null,
          image: profile.picture ?? null,
        };
      },
    },
  ],
  session: {
    strategy: "jwt",
    maxAge: 24 * 60 * 60,
    updateAge: 60 * 60,
  },
  pages: {
    signIn: "/sign-in",
  },
  callbacks: {
    authorized({ auth }) {
      return !!auth?.user;
    },
  },
  trustHost: true,
  useSecureCookies,
} satisfies NextAuthConfig;

export { oidcIssuer };
