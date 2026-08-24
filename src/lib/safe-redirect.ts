/**
 * Same-origin relative redirect validation for post-login callbackUrl.
 * Rejects absolute URLs, protocol-relative URLs, and backslash tricks.
 */

const DEFAULT_REDIRECT = "/dashboard";

/**
 * Return a safe relative path for Auth.js redirectTo, or the default.
 */
export function safeCallbackUrl(
  candidate: string | null | undefined,
  fallback: string = DEFAULT_REDIRECT,
): string {
  if (typeof candidate !== "string") {
    return fallback;
  }
  const trimmed = candidate.trim();
  if (!trimmed) {
    return fallback;
  }
  // Must be a path-only relative URL.
  if (!trimmed.startsWith("/")) {
    return fallback;
  }
  // Protocol-relative and scheme smuggling.
  if (trimmed.startsWith("//") || trimmed.includes("://")) {
    return fallback;
  }
  // Backslash can be normalized to "/" in some browsers/clients.
  if (trimmed.includes("\\")) {
    return fallback;
  }
  return trimmed;
}
