/**
 * Trust-boundary sanitization for free-text fields (title, description, name).
 * Strip unsafe HTML and reject script payloads. Store plain text; escape only
 * when interpolating into an HTML context (e.g. invite email bodies).
 */

const SCRIPT_PATTERN =
  /<\s*script\b|javascript\s*:|on\w+\s*=|<\s*iframe\b|<\s*object\b|<\s*embed\b|<\s*link\b|<\s*meta\b|data\s*:\s*text\/html/i;

const HTML_TAG_PATTERN = /<\/?[a-zA-Z][^>]*>/g;

export class SanitizeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SanitizeError";
  }
}

/** True if the text looks like an XSS / script injection attempt. */
export function containsDangerousPayload(input: string): boolean {
  return SCRIPT_PATTERN.test(input);
}

/** Strip HTML tags from text. */
export function stripHtml(input: string): string {
  return input.replace(HTML_TAG_PATTERN, "");
}

/** Escape HTML special characters for safe interpolation into HTML output. */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type SanitizeTextOptions = {
  /** Max length after trim; default 500 */
  maxLength?: number;
  /** If true (default), throw on script-like payloads instead of stripping */
  rejectDangerous?: boolean;
};

/**
 * Sanitize a user-facing text field at the API trust boundary.
 * Trims, rejects dangerous payloads (by default), and strips remaining tags.
 * Returns plain text suitable for DB storage and React text rendering.
 */
export function sanitizeText(input: string, options: SanitizeTextOptions = {}): string {
  const maxLength = options.maxLength ?? 500;
  const rejectDangerous = options.rejectDangerous ?? true;

  if (typeof input !== "string") {
    throw new SanitizeError("text must be a string");
  }

  const trimmed = input.trim();
  if (trimmed.length === 0) {
    throw new SanitizeError("text must not be empty");
  }

  if (rejectDangerous && containsDangerousPayload(trimmed)) {
    throw new SanitizeError("text contains disallowed script or HTML payload");
  }

  const stripped = stripHtml(trimmed);

  if (stripped.length === 0) {
    throw new SanitizeError("text must not be empty after sanitization");
  }

  if (stripped.length > maxLength) {
    throw new SanitizeError(`text exceeds max length of ${maxLength}`);
  }

  return stripped;
}

/** Optional text: empty/undefined → undefined; otherwise sanitize. */
export function sanitizeOptionalText(
  input: string | null | undefined,
  options: SanitizeTextOptions = {},
): string | undefined {
  if (input == null) {
    return undefined;
  }
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  return sanitizeText(trimmed, options);
}
