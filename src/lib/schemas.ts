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
    effectiveAt: z.string().min(1),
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

export const SplitShareInputSchema = z.object({
  userId: z.string().min(1),
  shareBps: z.number().int().min(0).max(10000),
  label: z.string().optional(),
});

export const MemberExitRequestSchema = z.object({
  shares: z.array(SplitShareInputSchema).optional(),
});

export const HouseholdMemberSchema = z.object({
  userId: z.string().min(1),
  displayName: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  label: z.string().min(1),
  shareBps: z.number().int().min(0).max(10000),
});

export const PendingHouseholdInviteSchema = z.object({
  id: z.string().min(1),
  inviteeEmail: z.email(),
  expiresAt: z.iso.datetime().nullable().optional(),
});

export const HouseholdRosterSchema = z.object({
  items: z.array(HouseholdMemberSchema),
  pendingInvites: z.array(PendingHouseholdInviteSchema),
});

export type SplitShareInputDto = z.infer<typeof SplitShareInputSchema>;
export type MemberExitRequest = z.infer<typeof MemberExitRequestSchema>;
export type HouseholdRosterDto = z.infer<typeof HouseholdRosterSchema>;

/** Optional designated owner for proxy create (defaults to session user). */
export const OwnerUserIdSchema = z.string().min(1);

export const TransactionCreateBodySchema = z.object({
  type: z.enum(["income", "expense"]),
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  amountMinor: z.union([z.string(), z.number()]),
  accountId: z.string().min(1),
  categoryId: z.string().min(1),
  effectiveAt: z.string().min(1),
  householdId: z.string().min(1).optional().nullable(),
  ownerUserId: OwnerUserIdSchema.optional(),
  splitOverride: z
    .array(z.object({ userId: z.string(), shareBps: z.number().int() }))
    .optional()
    .nullable(),
});

export const TransactionPatchBodySchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional().nullable(),
  amountMinor: z.union([z.string(), z.number()]).optional(),
  accountId: z.string().min(1).optional(),
  transferToAccountId: z.string().min(1).optional(),
  categoryId: z.string().min(1).optional().nullable(),
  effectiveAt: z.iso.datetime().optional(),
  householdId: z.string().min(1).optional().nullable(),
  splitOverride: z
    .array(z.object({ userId: z.string(), shareBps: z.number().int() }))
    .optional()
    .nullable(),
});

export const RecurringCreateBodySchema = z.object({
  kind: z.enum(["income", "expense", "transfer"]),
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  amountMinor: z.union([z.string(), z.number()]),
  accountId: z.string().min(1),
  categoryId: z.string().min(1).optional().nullable(),
  transferToAccountId: z.string().min(1).optional().nullable(),
  dayOfMonth: DayOfMonthSchema,
  householdId: z.string().min(1).optional().nullable(),
  ownerUserId: OwnerUserIdSchema.optional(),
  active: z.boolean().optional(),
  splitOverride: z
    .array(z.object({ userId: z.string(), shareBps: z.number().int() }))
    .optional()
    .nullable(),
});

export const RecurringPatchBodySchema = z.object({
  kind: z.enum(["income", "expense", "transfer"]).optional(),
  title: z.string().min(1).optional(),
  description: z.string().optional().nullable(),
  amountMinor: z.union([z.string(), z.number()]).optional(),
  accountId: z.string().min(1).optional(),
  categoryId: z.string().min(1).optional().nullable(),
  transferToAccountId: z.string().min(1).optional().nullable(),
  dayOfMonth: DayOfMonthSchema.optional(),
  householdId: z.string().min(1).optional().nullable(),
  ownerUserId: OwnerUserIdSchema.optional(),
  active: z.boolean().optional(),
  splitOverride: z
    .array(z.object({ userId: z.string(), shareBps: z.number().int() }))
    .optional()
    .nullable(),
});
