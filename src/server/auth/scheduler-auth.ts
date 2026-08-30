import { NextResponse } from "next/server";

export class SchedulerAuthError extends Error {
  constructor(
    public readonly status: 401 | 503,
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

/** Validates scheduler bearer token from the request Authorization header. */
export function requireSchedulerBearer(request: Request): void {
  const secret = process.env.SCHEDULER_SECRET?.trim();
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new SchedulerAuthError(503, "Scheduler is not configured");
    }
    throw new SchedulerAuthError(401, "Invalid scheduler credentials");
  }

  const token = parseBearerToken(request.headers.get("authorization"));
  if (!token || token !== secret) {
    throw new SchedulerAuthError(401, "Invalid scheduler credentials");
  }
}

export function schedulerAuthErrorResponse(err: SchedulerAuthError): NextResponse {
  return NextResponse.json(
    {
      error: {
        code: err.status === 401 ? "unauthorized" : "internal_error",
        message: err.message,
      },
    },
    { status: err.status },
  );
}
