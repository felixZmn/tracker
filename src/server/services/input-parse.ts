import { MoneyMinorSchema } from "@/src/lib/schemas";
import { ServiceError } from "@/src/server/api/service-error";
import { assertPositiveMinor } from "@/src/server/domain/money";
import type { ShareInput } from "@/src/server/domain/split";

export function parseAmountMinor(raw: string | number | bigint): bigint {
  const parsed = MoneyMinorSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ServiceError("validation_error", "amountMinor must be an integer string");
  }
  try {
    assertPositiveMinor(parsed.data);
  } catch {
    throw new ServiceError("validation_error", "amountMinor must be > 0");
  }
  return parsed.data;
}

export function parseEffectiveAt(raw: string | Date): Date {
  const date = raw instanceof Date ? raw : new Date(raw);
  if (Number.isNaN(date.getTime())) {
    throw new ServiceError("validation_error", "effectiveAt must be a valid date-time");
  }
  return date;
}

export function parseOverride(raw: unknown): ShareInput[] | null {
  if (!raw || !Array.isArray(raw)) return null;
  return raw.map((s) => {
    const row = s as { userId: string; shareBps: number };
    return { userId: row.userId, shareBps: row.shareBps };
  });
}
