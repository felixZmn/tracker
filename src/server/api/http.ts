import { NextResponse } from "next/server";

export type ApiErrorCode =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "validation_error"
  | "conflict"
  | "internal_error";

export type ApiErrorBody = {
  error: {
    code: ApiErrorCode;
    message: string;
  };
};

const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  validation_error: 400,
  conflict: 409,
  internal_error: 500,
};

/** Safe client-facing messages — never leak secrets, tokens, or stack traces. */
const SAFE_MESSAGES: Record<ApiErrorCode, string> = {
  unauthorized: "Authentication required",
  forbidden: "You do not have access to this resource",
  not_found: "Resource not found",
  validation_error: "Invalid request",
  conflict: "Request conflicts with current state",
  internal_error: "An unexpected error occurred",
};

export function jsonOk<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json(data, { status: 200, ...init });
}

export function jsonCreated<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json(data, { status: 201, ...init });
}

export function jsonNoContent(): NextResponse {
  return new NextResponse(null, { status: 204 });
}

export function jsonError(
  code: ApiErrorCode,
  message?: string,
  init?: ResponseInit,
): NextResponse<ApiErrorBody> {
  const status = STATUS_BY_CODE[code];
  // 500s always use the allow-listed message; other codes may pass a short
  // service message when it does not look like a stack/secret dump.
  const safeMessage =
    code === "internal_error"
      ? SAFE_MESSAGES.internal_error
      : message &&
          message.length > 0 &&
          message.length < 200 &&
          !message.includes("\n") &&
          !/at\s+\S+\s+\(/.test(message)
        ? message
        : SAFE_MESSAGES[code];

  // Never include stack, env, tokens, or raw DB errors in the payload.
  return NextResponse.json(
    {
      error: {
        code,
        message: safeMessage,
      },
    },
    { status, ...init },
  );
}
