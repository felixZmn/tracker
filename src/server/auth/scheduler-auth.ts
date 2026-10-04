import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export class SchedulerAuthError extends Error {
  constructor(
    public readonly status: 401 | 404 | 503,
    message: string,
  ) {
    super(message);
    this.name = "SchedulerAuthError";
  }
}

function parseBearerToken(header: string | null): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() || null;
}

function hostnameFromOrigin(origin: string | undefined): string | null {
  const raw = origin?.trim();
  if (!raw) return null;
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return host || null;
  } catch {
    return null;
  }
}

function requestHostnames(request: Request): string[] {
  const hosts: string[] = [];
  const forwarded = request.headers.get("x-forwarded-host");
  if (forwarded) {
    for (const part of forwarded.split(",")) {
      const host = part.trim().split(":")[0]?.toLowerCase();
      if (host) hosts.push(host);
    }
  }
  const hostHeader = request.headers.get("host");
  if (hostHeader) {
    const host = hostHeader.trim().split(":")[0]?.toLowerCase();
    if (host) hosts.push(host);
  }
  return hosts;
}

/** True when the request arrived via the public app origin (Ingress/Gateway). */
export function isPublicAppOriginRequest(request: Request): boolean {
  const publicHosts = new Set(
    [hostnameFromOrigin(process.env.APP_BASE_URL), hostnameFromOrigin(process.env.AUTH_URL)].filter(
      (h): h is string => !!h,
    ),
  );
  if (publicHosts.size === 0) return false;
  return requestHostnames(request).some((h) => publicHosts.has(h));
}

function secretsEqual(a: string, b: string): boolean {
  const digestA = createHash("sha256").update(a, "utf8").digest();
  const digestB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(digestA, digestB);
}

/** Validates scheduler bearer token from the request Authorization header. */
export function requireSchedulerBearer(request: Request): void {
  if (process.env.NODE_ENV === "production" && isPublicAppOriginRequest(request)) {
    throw new SchedulerAuthError(404, "Not found");
  }

  const secret = process.env.SCHEDULER_SECRET?.trim();
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new SchedulerAuthError(503, "Scheduler is not configured");
    }
    throw new SchedulerAuthError(401, "Invalid scheduler credentials");
  }

  const token = parseBearerToken(request.headers.get("authorization"));
  if (!token || !secretsEqual(token, secret)) {
    throw new SchedulerAuthError(401, "Invalid scheduler credentials");
  }
}

export function schedulerAuthErrorResponse(err: SchedulerAuthError): NextResponse {
  const code =
    err.status === 401
      ? "unauthorized"
      : err.status === 404
        ? "not_found"
        : "internal_error";
  return NextResponse.json(
    {
      error: {
        code,
        message: err.message,
      },
    },
    { status: err.status },
  );
}
