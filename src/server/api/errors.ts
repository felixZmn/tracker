import { ZodError } from "zod";
import { AuthError } from "@/src/server/auth/session";
import { SanitizeError } from "@/src/server/api/sanitize";
import { ServiceError } from "@/src/server/api/service-error";
import { jsonError } from "@/src/server/api/http";
import { logError } from "@/src/server/api/log";
import type { NextResponse } from "next/server";

export { ServiceError } from "@/src/server/api/service-error";

export function handleRouteError(err: unknown): NextResponse {
  if (err instanceof AuthError) {
    return jsonError(
      err.code === "forbidden" ? "forbidden" : "unauthorized",
      err.message,
    );
  }
  if (err instanceof SanitizeError) {
    return jsonError("validation_error", err.message);
  }
  if (err instanceof ServiceError) {
    // Never surface internal_error detail to clients — use allow-listed message.
    if (err.code === "internal_error") {
      logError("service internal_error", err);
      return jsonError("internal_error");
    }
    return jsonError(err.code, err.message);
  }
  if (err instanceof ZodError) {
    return jsonError("validation_error", "Invalid request");
  }
  logError("unhandled route error", err);
  return jsonError("internal_error");
}
