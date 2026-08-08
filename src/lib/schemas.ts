import { z } from "zod";

/** Integer minor units as string or bigint-compatible input for JSON APIs. */
export const MoneyMinorSchema = z
  .union([z.string().regex(/^-?\d+$/), z.number().int().safe(), z.bigint()])
  .transform((v) => (typeof v === "bigint" ? v : BigInt(v)));

/** UTC calendar month YYYY-MM */
export const YearMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "yearMonth must be YYYY-MM (UTC)");

/** ISO 4217 currency code (3 letters) */
export const CurrencyCodeSchema = z
  .string()
  .length(3)
  .regex(/^[A-Za-z]{3}$/, "currency must be ISO 4217")
  .transform((c) => c.toUpperCase());

export type MoneyMinor = z.infer<typeof MoneyMinorSchema>;
export type YearMonth = z.infer<typeof YearMonthSchema>;
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>;
