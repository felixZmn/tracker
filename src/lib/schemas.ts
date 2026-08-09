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

/** Positive integer minor units (transfers, recurring amounts). */
export const PositiveMoneyMinorSchema = z
  .union([z.string().regex(/^[1-9]\d*$/), z.number().int().positive()])
  .transform((v) => BigInt(v));

/** Calendar day of month for monthly recurrence (1–31). */
export const DayOfMonthSchema = z.number().int().min(1).max(31);

export const TransferCreateSchema = z
  .object({
    fromAccountId: z.string().min(1),
    toAccountId: z.string().min(1),
    amountMinor: PositiveMoneyMinorSchema,
    title: z.string().min(1).max(200),
    description: z.string().max(2000).optional().nullable(),
    effectiveAt: z.string().datetime(),
  })
  .refine((v) => v.fromAccountId !== v.toAccountId, {
    message: "fromAccountId and toAccountId must differ",
  });

export const CsvImportRowResultSchema = z.object({
  lineNumber: z.number().int().positive(),
  status: z.enum([
    "create_transaction",
    "create_transfer",
    "skipped",
    "failed",
    "created",
  ]),
  message: z.string(),
  title: z.string().optional(),
  amountMinor: z.string().regex(/^-?\d+$/).optional(),
  pairedLineNumber: z.number().int().positive().optional(),
  householdTagged: z.boolean().optional(),
});

export const CsvImportReportSchema = z.object({
  delimiter: z.enum([",", ";"]),
  createdCount: z.number().int().min(0),
  skippedCount: z.number().int().min(0),
  failedCount: z.number().int().min(0),
  accountsToCreate: z.array(z.string()),
  categoriesToCreate: z.array(
    z.object({
      name: z.string(),
      kind: z.enum(["income", "expense"]),
    }),
  ),
  rows: z.array(CsvImportRowResultSchema),
});

export type MoneyMinor = z.infer<typeof MoneyMinorSchema>;
export type YearMonth = z.infer<typeof YearMonthSchema>;
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>;
export type TransferCreate = z.infer<typeof TransferCreateSchema>;
export type CsvImportReportDto = z.infer<typeof CsvImportReportSchema>;
