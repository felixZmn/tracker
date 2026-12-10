/**
 * Edge-safe Auth.js environment resolution.
 * Production process startup fails closed on missing or placeholder secrets.
 * During `next build` (NEXT_PHASE=phase-production-build), the check is
 * skipped so CI can compile without baking real AUTH_* into the image.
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
 * Throws at production process startup when required values are missing or
 * known placeholders. Skips that check during Next.js compile
 * (`NEXT_PHASE=phase-production-build`) so `next build` / CI can collect page
 * data without real secrets. Outside production runtime, supplies local-only
 * placeholders so tests and unset local env can still load the module — never
 * use those in production.
 */
export function resolveAuthEnv(
  env: NodeJS.ProcessEnv = process.env,
): AuthEnv {
  const secret = env.AUTH_SECRET?.trim() || undefined;
  const oidcIssuer = env.AUTH_OIDC_ISSUER?.trim() || undefined;
  const oidcClientId = env.AUTH_OIDC_CLIENT_ID?.trim() || undefined;
  const oidcClientSecret = env.AUTH_OIDC_CLIENT_SECRET?.trim() || undefined;
  const oidcWellKnown = env.AUTH_OIDC_WELL_KNOWN?.trim() || undefined;

  const productionRuntime =
    env.NODE_ENV === "production" &&
    env.NEXT_PHASE !== "phase-production-build";

  if (productionRuntime) {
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
    if (!env.AUTH_URL?.trim()) {
      problems.push("AUTH_URL is missing (set to the public https origin)");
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
