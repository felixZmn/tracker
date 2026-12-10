const REDACT_KEYS =
  /^(password|secret|token|authorization|cookie|email|database_url|auth_secret|client_secret)$/i;

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const CONN_RE = /postgres(?:ql)?:\/\/[^\s"']+/gi;

/** Redact secrets/PII from values before writing to logs. */
export function redactForLog(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[Truncated]";
  if (value == null) return value;
  if (typeof value === "string") {
    return value
      .replace(CONN_RE, "postgresql://[redacted]")
      .replace(BEARER_RE, "Bearer [redacted]")
      .replace(EMAIL_RE, "[email]");
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: String(redactForLog(value.message)),
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((v) => redactForLog(v, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = REDACT_KEYS.test(k) ? "[redacted]" : redactForLog(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

export function logError(message: string, detail?: unknown): void {
  if (detail === undefined) {
    console.error(message);
    return;
  }
  console.error(message, redactForLog(detail));
}
