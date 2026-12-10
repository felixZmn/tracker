import { z } from "zod";

/** Integer minor units as string or bigint-compatible input for JSON APIs (≤16 digits). */
export const MoneyMinorSchema = z
  .union([
    z.string().regex(/^-?\d{1,16}$/),
    z.number().int().safe(),
    z.bigint(),
  ])
  .transform((v) => {
    const asBig = typeof v === "bigint" ? v : BigInt(v);
    const abs = asBig < 0n ? -asBig : asBig;
    if (abs.toString().length > 16) {
      throw new z.ZodError([
        {
          code: "custom",
          message: "amountMinor exceeds allowed magnitude",
          path: [],
        },
      ]);
    }
    return asBig;
  });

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

/** Positive integer minor units (transfers, recurring amounts), ≤16 digits. */
export const PositiveMoneyMinorSchema = z
  .union([
    z.string().regex(/^[1-9]\d{0,15}$/),
    z.number().int().positive().safe(),
  ])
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
  label: z.string().min(1),
  shareBps: z.number().int().min(0).max(10000),
});

export const PendingHouseholdInviteSchema = z.object({
  id: z.string().min(1),
  inviteeEmail: z.email().nullable().optional(),
  inviteeLabel: z.string().nullable().optional(),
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

const AmountMinorInputSchema = z.union([
  z.string().regex(/^-?\d{1,16}$/),
  z.number().int().safe(),
]);

const EffectiveAtSchema = z
  .string()
  .min(1)
  .refine((value) => {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return false;
    const min = Date.UTC(2000, 0, 1);
    const max = Date.now() + 5 * 365.25 * 24 * 60 * 60 * 1000;
    const t = d.getTime();
    return t >= min && t <= max;
  }, "effectiveAt out of allowed range");

export const TransactionCreateBodySchema = z.object({
  type: z.enum(["income", "expense"]),
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  amountMinor: AmountMinorInputSchema,
  accountId: z.string().min(1),
  categoryId: z.string().min(1),
  effectiveAt: EffectiveAtSchema,
  householdId: z.string().min(1).optional().nullable(),
  ownerUserId: OwnerUserIdSchema.optional(),
  splitOverride: z
    .array(z.object({ userId: z.string().min(1), shareBps: z.number().int().min(0).max(10000) }))
    .optional()
    .nullable(),
});

export const TransactionPatchBodySchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional().nullable(),
  amountMinor: AmountMinorInputSchema.optional(),
  accountId: z.string().min(1).optional(),
  transferToAccountId: z.string().min(1).optional(),
  categoryId: z.string().min(1).optional().nullable(),
  effectiveAt: z.iso.datetime().optional(),
  householdId: z.string().min(1).optional().nullable(),
  splitOverride: z
    .array(z.object({ userId: z.string().min(1), shareBps: z.number().int().min(0).max(10000) }))
    .optional()
    .nullable(),
});

export const RecurringCreateBodySchema = z.object({
  kind: z.enum(["income", "expense", "transfer"]),
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  amountMinor: AmountMinorInputSchema,
  accountId: z.string().min(1),
  categoryId: z.string().min(1).optional().nullable(),
  transferToAccountId: z.string().min(1).optional().nullable(),
  dayOfMonth: DayOfMonthSchema,
  householdId: z.string().min(1).optional().nullable(),
  ownerUserId: OwnerUserIdSchema.optional(),
  active: z.boolean().optional(),
  splitOverride: z
    .array(z.object({ userId: z.string().min(1), shareBps: z.number().int().min(0).max(10000) }))
    .optional()
    .nullable(),
});

export const RecurringPatchBodySchema = z.object({
  kind: z.enum(["income", "expense", "transfer"]).optional(),
  title: z.string().min(1).optional(),
  description: z.string().optional().nullable(),
  amountMinor: AmountMinorInputSchema.optional(),
  accountId: z.string().min(1).optional(),
  categoryId: z.string().min(1).optional().nullable(),
  transferToAccountId: z.string().min(1).optional().nullable(),
  dayOfMonth: DayOfMonthSchema.optional(),
  householdId: z.string().min(1).optional().nullable(),
  ownerUserId: OwnerUserIdSchema.optional(),
  active: z.boolean().optional(),
  splitOverride: z
    .array(z.object({ userId: z.string().min(1), shareBps: z.number().int().min(0).max(10000) }))
    .optional()
    .nullable(),
});
