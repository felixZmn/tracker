import type { ApiErrorCode } from "@/src/server/api/http";

export class ServiceError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ServiceError";
  }
}
