import type { NextAuthConfig } from "next-auth";
import { resolveAuthEnv } from "@/src/server/auth/env";

/**
 * Edge-compatible Auth.js config (no Prisma / Node-only imports).
 * Used by middleware. Full callbacks with user upsert live in auth.ts.
 */
const authEnv = resolveAuthEnv();
const oidcIssuer = authEnv.oidcIssuer;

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
} satisfies NextAuthConfig;

export { oidcIssuer };
