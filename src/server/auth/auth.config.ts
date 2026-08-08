import type { NextAuthConfig } from "next-auth";

/**
 * Edge-compatible Auth.js config (no Prisma / Node-only imports).
 * Used by middleware. Full callbacks with user upsert live in auth.ts.
 */
const oidcIssuer = process.env.AUTH_OIDC_ISSUER ?? "https://example.invalid/oidc";
const oidcClientId = process.env.AUTH_OIDC_CLIENT_ID ?? "tracker";
const oidcClientSecret = process.env.AUTH_OIDC_CLIENT_SECRET ?? "replace-me";

export const authConfig = {
  providers: [
    {
      id: "oidc",
      name: "OIDC",
      type: "oidc",
      issuer: oidcIssuer,
      clientId: oidcClientId,
      clientSecret: oidcClientSecret,
      ...(process.env.AUTH_OIDC_WELL_KNOWN
        ? { wellKnown: process.env.AUTH_OIDC_WELL_KNOWN }
        : {}),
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
