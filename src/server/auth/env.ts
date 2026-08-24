/**
 * Edge-safe Auth.js environment resolution.
 * Production fails closed on missing or placeholder secrets.
 */

const PLACEHOLDER_SECRETS = new Set([
  "dev-only-change-me",
  "generate-a-long-random-secret",
  "replace-me",
  "change-me",
]);

const PLACEHOLDER_ISSUERS = new Set(["https://example.invalid/oidc"]);

export type AuthEnv = {
  secret: string;
  oidcIssuer: string;
  oidcClientId: string;
  oidcClientSecret: string;
  oidcWellKnown: string | undefined;
};

export function isInsecureSecret(value: string | undefined): boolean {
  if (!value) return true;
  return PLACEHOLDER_SECRETS.has(value.trim());
}

export function isInsecureIssuer(value: string | undefined): boolean {
  if (!value) return true;
  return PLACEHOLDER_ISSUERS.has(value.trim());
}

/**
 * Resolve Auth.js / OIDC settings from the environment.
 * Throws in production when required values are missing or known placeholders.
 * Outside production, supplies local-only placeholders so tests and unset
 * local env can still load the module — never use those in production.
 */
export function resolveAuthEnv(
  env: NodeJS.ProcessEnv = process.env,
): AuthEnv {
  const secret = env.AUTH_SECRET?.trim() || undefined;
  const oidcIssuer = env.AUTH_OIDC_ISSUER?.trim() || undefined;
  const oidcClientId = env.AUTH_OIDC_CLIENT_ID?.trim() || undefined;
  const oidcClientSecret = env.AUTH_OIDC_CLIENT_SECRET?.trim() || undefined;
  const oidcWellKnown = env.AUTH_OIDC_WELL_KNOWN?.trim() || undefined;

  const production = env.NODE_ENV === "production";

  if (production) {
    const problems: string[] = [];
    if (isInsecureSecret(secret)) {
      problems.push("AUTH_SECRET is missing or a known placeholder");
    }
    if (isInsecureIssuer(oidcIssuer)) {
      problems.push("AUTH_OIDC_ISSUER is missing or a known placeholder");
    }
    if (!oidcClientId) {
      problems.push("AUTH_OIDC_CLIENT_ID is missing");
    }
    if (isInsecureSecret(oidcClientSecret)) {
      problems.push("AUTH_OIDC_CLIENT_SECRET is missing or a known placeholder");
    }
    if (problems.length > 0) {
      throw new Error(
        `Insecure auth configuration in production: ${problems.join("; ")}. ` +
          "Set real AUTH_SECRET and AUTH_OIDC_* values (see .env.example).",
      );
    }
  }

  return {
    secret: secret ?? "dev-only-change-me",
    oidcIssuer: oidcIssuer ?? "https://example.invalid/oidc",
    oidcClientId: oidcClientId ?? "tracker",
    oidcClientSecret: oidcClientSecret ?? "replace-me",
    oidcWellKnown: oidcWellKnown || undefined,
  };
}
