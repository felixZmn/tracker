import { Prisma, type RecurringDefinition, type PrismaClient } from "@/src/generated/prisma/client";
import { prisma } from "@/src/server/db/prisma";
import { logError } from "@/src/server/api/log";
import { ServiceError } from "@/src/server/api/service-error";
import { sanitizeOptionalText, sanitizeText } from "@/src/server/api/sanitize";
import {
  ensureSplitCoversDate,
  getHouseholdForMember,
  type ShareBpsInput,
} from "@/src/server/services/household-service";
import { assertActiveCoMembers } from "@/src/server/services/household-proxy-authz";
import {
  assertSplitOverrideValid,
  replaceRecurringSplitShares,
  replaceTransactionSplitShares,
} from "@/src/server/services/split-override";
import { MoneyMinorSchema, DayOfMonthSchema } from "@/src/lib/schemas";
import { assertPositiveMinor } from "@/src/server/domain/money";
import {
  isMonthDueForCatchUp,
  occurrenceDateUtc,
  shouldSkipMonthOnActivate,
} from "@/src/server/domain/recurring-schedule";
import { markSettlementsStaleForHouseholdMonth } from "@/src/server/services/settlement-service";
import { serializeRecurring } from "@/src/server/api/serialize";

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
  );
}

export type CreateRecurringInput = {
  kind: "income" | "expense" | "transfer";
  title: string;
  description?: string | null;
  amountMinor: string | number | bigint;
  accountId: string;
  categoryId?: string | null;
  transferToAccountId?: string | null;
  householdId?: string | null;
  ownerUserId?: string | null;
  dayOfMonth: number;
  active?: boolean;
  splitOverride?: ShareBpsInput[] | null;
};

export type PatchRecurringInput = {
  kind?: "income" | "expense" | "transfer";
  title?: string;
  description?: string | null;
  amountMinor?: string | number | bigint;
  accountId?: string;
  categoryId?: string | null;
  transferToAccountId?: string | null;
  dayOfMonth?: number;
  active?: boolean;
  ownerUserId?: string | null;
  householdId?: string | null;
  splitOverride?: ShareBpsInput[] | null;
};

function parsePositiveAmount(raw: string | number | bigint): bigint {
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

function utcYearMonth(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function addUtcMonths(yearMonth: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth);
  if (!match) throw new Error("invalid yearMonth");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return utcYearMonth(d);
}

async function assertRecurringAuthz(
  userId: string,
  definition: Pick<RecurringDefinition, "userId" | "householdId">,
) {
  if (!definition.householdId) {
    if (definition.userId !== userId) {
      throw new ServiceError("forbidden", "Not allowed to access this recurring definition");
    }
    return;
  }
  await getHouseholdForMember(userId, definition.householdId);
}

async function getRecurringForAuthz(userId: string, definitionId: string) {
  const definition = await prisma.recurringDefinition.findFirst({
    where: { id: definitionId, deletedAt: null },
  });
  if (!definition) {
    throw new ServiceError("not_found", "Recurring definition not found");
  }
  await assertRecurringAuthz(userId, definition);
  return definition;
}

export async function listRecurringDefinitions(userId: string) {
  const memberships = await prisma.householdMembership.findMany({
    where: { userId, status: "active" },
    select: { householdId: true },
  });
  const householdIds = memberships.map((m) => m.householdId);

  return prisma.recurringDefinition.findMany({
    where: {
      deletedAt: null,
      OR: [{ userId, householdId: null }, { householdId: { in: householdIds } }],
    },
    include: {
      user: { select: { id: true, displayName: true, email: true } },
      createdBy: { select: { id: true, displayName: true, email: true } },
      updatedBy: { select: { id: true, displayName: true, email: true } },
    },
    orderBy: [{ active: "desc" }, { createdAt: "desc" }],
  });
}

export async function createRecurringDefinition(actorUserId: string, input: CreateRecurringInput) {
  const title = sanitizeText(input.title, { maxLength: 200 });
  const description = sanitizeOptionalText(input.description ?? undefined, {
    maxLength: 2000,
  });
  const amountMinor = parsePositiveAmount(input.amountMinor);
  const dayOfMonth = DayOfMonthSchema.parse(input.dayOfMonth);
  const active = input.active !== false;
  const ownerUserId = input.ownerUserId?.trim() || actorUserId;
  const isProxy = ownerUserId !== actorUserId;

  if (input.splitOverride) {
    if (!input.householdId) {
      throw new ServiceError("validation_error", "splitOverride requires a household");
    }
    await assertSplitOverrideValid(input.householdId, input.splitOverride);
  }

  if (isProxy) {
    if (input.kind !== "expense") {
      throw new ServiceError(
        "validation_error",
        "Only expense recurring definitions can be created for another member",
      );
    }
    if (!input.householdId) {
      throw new ServiceError(
        "validation_error",
        "householdId is required when designating another owner",
      );
    }
  }

  if (input.kind === "transfer") {
    if (input.householdId) {
      throw new ServiceError("validation_error", "Recurring transfers must be personal");
    }
    if (isProxy) {
      throw new ServiceError(
        "validation_error",
        "Recurring transfers cannot designate another owner",
      );
    }
    if (input.splitOverride) {
      throw new ServiceError("validation_error", "splitOverride is not allowed for transfers");
    }
    const transferToAccountId = input.transferToAccountId?.trim();
    if (!transferToAccountId) {
      throw new ServiceError("validation_error", "transferToAccountId is required for transfers");
    }
    if (transferToAccountId === input.accountId) {
      throw new ServiceError("validation_error", "fromAccountId and toAccountId must differ");
    }
    if (input.categoryId) {
      throw new ServiceError("validation_error", "categoryId is not allowed for transfers");
    }

    return prisma.$transaction(async (db) => {
      const owner = await db.user.findUniqueOrThrow({ where: { id: actorUserId } });
      if (!owner.currency) {
        throw new ServiceError("validation_error", "Set your currency before creating recurring");
      }

      const fromAccount = await assertActiveAccountForUser(db, input.accountId, actorUserId);
      const toAccount = await assertActiveAccountForUser(
        db,
        transferToAccountId,
        actorUserId,
        ARCHIVED_TRANSFER_TO_WARNING,
      );
      if (fromAccount.currency !== toAccount.currency) {
        throw new ServiceError("validation_error", "Accounts must share the same currency");
      }
      if (fromAccount.currency !== owner.currency) {
        throw new ServiceError("validation_error", "Account currency mismatch");
      }

      return db.recurringDefinition.create({
        data: {
          userId: actorUserId,
          createdByUserId: actorUserId,
          updatedByUserId: actorUserId,
          kind: "transfer",
          title,
          description: description ?? null,
          amountMinor,
          currency: owner.currency,
          accountId: fromAccount.id,
          transferToAccountId: toAccount.id,
          categoryId: null,
          householdId: null,
          dayOfMonth,
          active,
        },
      });
    });
  }

  if (!input.categoryId) {
    throw new ServiceError("validation_error", "categoryId is required");
  }
  const categoryKind = input.kind;

  return prisma.$transaction(async (db) => {
    if (isProxy && input.householdId) {
      await assertActiveCoMembers(actorUserId, ownerUserId, input.householdId);
    }

    const owner = await db.user.findUniqueOrThrow({ where: { id: ownerUserId } });
    if (!owner.currency) {
      throw new ServiceError("validation_error", "Set your currency before creating recurring");
    }

    const account = await assertActiveAccountForUser(db, input.accountId, ownerUserId);

    const category = await assertActiveCategoryForUser(
      db,
      input.categoryId!,
      ownerUserId,
      categoryKind,
    );

    let householdId: string | null = null;
    if (input.householdId) {
      const membership = await db.householdMembership.findFirst({
        where: { householdId: input.householdId, userId: ownerUserId, status: "active" },
        include: { household: true },
      });
      if (!membership) {
        throw new ServiceError("forbidden", "Not a household member");
      }
      if (!isProxy) {
        await getHouseholdForMember(actorUserId, input.householdId);
      }
      if (membership.household.currency !== owner.currency) {
        throw new ServiceError("validation_error", "Household currency must match your currency");
      }
      householdId = input.householdId;
    } else if (isProxy) {
      throw new ServiceError(
        "validation_error",
        "Personal recurring cannot designate another owner",
      );
    }

    const created = await db.recurringDefinition.create({
      data: {
        userId: ownerUserId,
        createdByUserId: actorUserId,
        updatedByUserId: actorUserId,
        kind: categoryKind,
        title,
        description: description ?? null,
        amountMinor,
        currency: owner.currency,
        accountId: account.id,
        categoryId: category.id,
        householdId,
        dayOfMonth,
        active,
        splitOverride: input.splitOverride ?? undefined,
      },
    });
    await replaceRecurringSplitShares(
      db,
      created.id,
      householdId,
      input.splitOverride ?? null,
    );
    return created;
  });
}

export async function patchRecurringDefinition(
  actorUserId: string,
  definitionId: string,
  input: PatchRecurringInput,
) {
  const existing = await getRecurringForAuthz(actorUserId, definitionId);

  if (input.kind !== undefined && input.kind !== existing.kind) {
    throw new ServiceError("validation_error", "Recurring kind cannot be changed on edit");
  }

  if (input.householdId !== undefined) {
    const requested = input.householdId ?? null;
    const stored = existing.householdId ?? null;
    if (requested !== stored) {
      throw new ServiceError("validation_error", "Household scope cannot be changed on edit");
    }
  }

  const data: {
    title?: string;
    description?: string | null;
    amountMinor?: bigint;
    accountId?: string;
    categoryId?: string | null;
    transferToAccountId?: string | null;
    dayOfMonth?: number;
    active?: boolean;
    userId?: string;
    splitOverride?: ShareBpsInput[] | null;
    updatedByUserId: string;
  } = { updatedByUserId: actorUserId };

  if (input.title !== undefined) {
    data.title = sanitizeText(input.title, { maxLength: 200 });
  }
  if (input.description !== undefined) {
    data.description =
      input.description === null
        ? null
        : (sanitizeOptionalText(input.description, { maxLength: 2000 }) ?? null);
  }
  if (input.amountMinor !== undefined) {
    data.amountMinor = parsePositiveAmount(input.amountMinor);
  }
  if (input.dayOfMonth !== undefined) {
    data.dayOfMonth = DayOfMonthSchema.parse(input.dayOfMonth);
  }
  if (input.active !== undefined) {
    data.active = input.active;
  }

  return prisma.$transaction(async (db) => {
    const ownerUserId =
      input.ownerUserId === undefined || input.ownerUserId === null
        ? existing.userId
        : input.ownerUserId.trim();
    if (!ownerUserId) {
      throw new ServiceError("validation_error", "ownerUserId is required");
    }
    const householdId = existing.householdId;

    if (
      existing.kind === "income" &&
      input.ownerUserId !== undefined &&
      input.ownerUserId !== null &&
      ownerUserId !== actorUserId
    ) {
      throw new ServiceError(
        "validation_error",
        "Recurring income cannot be designated for another member",
      );
    }

    if (!householdId && ownerUserId !== actorUserId) {
      throw new ServiceError(
        "validation_error",
        "Personal recurring definitions must be owned by the acting user",
      );
    }
    if (householdId) {
      await assertActiveCoMembers(actorUserId, ownerUserId, householdId);
    }

    const owner = await db.user.findUnique({
      where: { id: ownerUserId },
    });
    if (!owner?.currency) {
      throw new ServiceError("validation_error", "Designated owner must have a currency set");
    }
    if (owner.currency !== existing.currency) {
      throw new ServiceError(
        "validation_error",
        "Designated owner currency must match recurring currency",
      );
    }

    if (existing.kind === "transfer") {
      const fromAccountId = input.accountId ?? existing.accountId;
      const toAccountId = input.transferToAccountId ?? existing.transferToAccountId;
      if (!toAccountId) {
        throw new ServiceError("validation_error", "transferToAccountId is required for transfers");
      }
      if (fromAccountId === toAccountId) {
        throw new ServiceError("validation_error", "fromAccountId and toAccountId must differ");
      }

      const fromAccount = await assertActiveAccountForUser(db, fromAccountId, ownerUserId);
      const toAccount = await assertActiveAccountForUser(
        db,
        toAccountId,
        ownerUserId,
        ARCHIVED_TRANSFER_TO_WARNING,
      );
      if (fromAccount.currency !== toAccount.currency) {
        throw new ServiceError("validation_error", "Accounts must share the same currency");
      }
      if (fromAccount.currency !== owner.currency) {
        throw new ServiceError("validation_error", "Account currency mismatch");
      }

      if (input.accountId !== undefined || ownerUserId !== existing.userId) {
        data.accountId = fromAccount.id;
      }
      if (input.transferToAccountId !== undefined || ownerUserId !== existing.userId) {
        data.transferToAccountId = toAccount.id;
      }
    } else {
      const accountId = input.accountId ?? existing.accountId;
      const account = await assertActiveAccountForUser(db, accountId, ownerUserId);
      if (account.currency !== owner.currency) {
        throw new ServiceError("validation_error", "Account currency mismatch");
      }

      const categoryId = input.categoryId ?? existing.categoryId;
      if (!categoryId) {
        throw new ServiceError("validation_error", "categoryId is required");
      }
      const category = await assertActiveCategoryForUser(
        db,
        categoryId,
        ownerUserId,
        existing.kind as "income" | "expense",
      );

      if (input.accountId !== undefined || ownerUserId !== existing.userId) {
        data.accountId = account.id;
      }
      if (input.categoryId !== undefined || ownerUserId !== existing.userId) {
        data.categoryId = category.id;
      }
    }

    if (householdId) {
      const household = await db.household.findUnique({
        where: { id: householdId },
      });
      if (!household) {
        throw new ServiceError("not_found", "Household not found");
      }
      if (household.currency !== owner.currency) {
        throw new ServiceError(
          "validation_error",
          "Household currency must match designated owner currency",
        );
      }
    }

    if (ownerUserId !== existing.userId) {
      data.userId = ownerUserId;
    }
    if (input.splitOverride !== undefined) {
      if (input.splitOverride !== null) {
        if (!householdId) {
          throw new ServiceError("validation_error", "splitOverride requires a household");
        }
        await assertSplitOverrideValid(householdId, input.splitOverride, db);
        data.splitOverride = input.splitOverride;
      } else {
        data.splitOverride = Prisma.DbNull as unknown as null;
      }
    }

    // Past occurrences / generated transactions are intentionally left unchanged (FR-007).
    const updated = await db.recurringDefinition.update({
      where: { id: definitionId },
      data: data as Prisma.RecurringDefinitionUncheckedUpdateInput,
    });
    if (input.splitOverride !== undefined || input.householdId !== undefined) {
      await replaceRecurringSplitShares(
        db,
        updated.id,
        updated.householdId,
        updated.splitOverride as ShareBpsInput[] | null,
      );
    }
    return updated;
  });
}

export async function deleteRecurringDefinition(userId: string, definitionId: string) {
  await getRecurringForAuthz(userId, definitionId);
  await prisma.recurringDefinition.update({
    where: { id: definitionId },
    data: { deletedAt: new Date(), active: false, updatedByUserId: userId },
  });
}

export const serializeRecurringDefinition = serializeRecurring;

function wasActiveOnOccurrence(definition: RecurringDefinition, occurrence: Date): boolean {
  if (definition.createdAt > occurrence) {
    return false;
  }
  if (definition.deletedAt && definition.deletedAt <= occurrence) {
    return false;
  }
  return definition.active;
}

const ARCHIVED_ACCOUNT_WARNING =
  "Linked account is archived. Restore the account or choose another.";
const ARCHIVED_CATEGORY_WARNING =
  "Linked category is archived. Restore the category or choose another.";
const ARCHIVED_TRANSFER_TO_WARNING =
  "Transfer destination account is archived. Restore the account or choose another.";

async function assertActiveAccountForUser(
  db: Prisma.TransactionClient,
  accountId: string,
  userId: string,
  archivedMessage = ARCHIVED_ACCOUNT_WARNING,
) {
  const account = await db.account.findFirst({
    where: { id: accountId, userId },
  });
  if (!account) {
    throw new ServiceError("not_found", "Account not found");
  }
  if (account.archivedAt) {
    throw new ServiceError("validation_error", archivedMessage);
  }
  return account;
}

async function assertActiveCategoryForUser(
  db: Prisma.TransactionClient,
  categoryId: string,
  userId: string,
  expectedKind: "income" | "expense",
) {
  const category = await db.category.findFirst({
    where: { id: categoryId, userId },
  });
  if (!category) {
    throw new ServiceError("not_found", "Category not found");
  }
  if (category.archivedAt) {
    throw new ServiceError("validation_error", ARCHIVED_CATEGORY_WARNING);
  }
  if (category.kind !== expectedKind) {
    throw new ServiceError("validation_error", "Category kind must match recurring kind");
  }
  return category;
}

async function archivedLinkWarning(
  db: Prisma.TransactionClient,
  definition: Pick<
    RecurringDefinition,
    "kind" | "accountId" | "categoryId" | "transferToAccountId"
  >,
): Promise<string | null> {
  const account = await db.account.findUnique({
    where: { id: definition.accountId },
    select: { archivedAt: true },
  });
  if (account?.archivedAt) return ARCHIVED_ACCOUNT_WARNING;

  if (definition.kind === "transfer") {
    if (!definition.transferToAccountId) return ARCHIVED_TRANSFER_TO_WARNING;
    const toAccount = await db.account.findUnique({
      where: { id: definition.transferToAccountId },
      select: { archivedAt: true },
    });
    if (toAccount?.archivedAt) return ARCHIVED_TRANSFER_TO_WARNING;
    return null;
  }

  if (!definition.categoryId) return ARCHIVED_CATEGORY_WARNING;
  const category = await db.category.findUnique({
    where: { id: definition.categoryId },
    select: { archivedAt: true },
  });
  if (category?.archivedAt) return ARCHIVED_CATEGORY_WARNING;
  return null;
}

export type RecurringRunCounts = {
  createdCount: number;
  skippedCount: number;
  warningCount: number;
};

type MonthProcessResult = {
  createdCount: number;
  skippedCount: number;
  warningSet: boolean;
};

export async function processDueMonthsForDefinition(
  definition: RecurringDefinition,
  now: Date,
  db: PrismaClient = prisma,
): Promise<MonthProcessResult> {
  const currentMonth = utcYearMonth(now);
  const previousMonth = addUtcMonths(currentMonth, -1);
  const monthsToCheck = [previousMonth, currentMonth];

  let createdCount = 0;
  let skippedCount = 0;
  let warningSet = false;

  for (const yearMonth of monthsToCheck) {
    const occurrence = occurrenceDateUtc(yearMonth, definition.dayOfMonth);
    if (!wasActiveOnOccurrence(definition, occurrence)) {
      skippedCount += 1;
      continue;
    }

    const createdYm = utcYearMonth(definition.createdAt);
    if (
      yearMonth === createdYm &&
      shouldSkipMonthOnActivate(yearMonth, definition.dayOfMonth, now)
    ) {
      skippedCount += 1;
      continue;
    }

    if (!isMonthDueForCatchUp(yearMonth, definition.dayOfMonth, now)) {
      skippedCount += 1;
      continue;
    }

    const existingOccurrence = await db.recurringOccurrence.findUnique({
      where: {
        definitionId_yearMonth: { definitionId: definition.id, yearMonth },
      },
    });
    if (existingOccurrence) {
      skippedCount += 1;
      continue;
    }

    const archivedWarning = await archivedLinkWarning(db, definition);
    if (archivedWarning) {
      await db.recurringDefinition.update({
        where: { id: definition.id },
        data: {
          generationWarning: sanitizeOptionalText(archivedWarning, { maxLength: 500 }),
        },
      });
      warningSet = true;
      skippedCount += 1;
      continue;
    }

    let created: { id: string } | null = null;
    try {
      created = await db.$transaction(async (tx) => {
        const dup = await tx.recurringOccurrence.findUnique({
          where: {
            definitionId_yearMonth: { definitionId: definition.id, yearMonth },
          },
        });
        if (dup) return null;

        const archivedInTx = await archivedLinkWarning(tx, definition);
        if (archivedInTx) {
          await tx.recurringDefinition.update({
            where: { id: definition.id },
            data: {
              generationWarning: sanitizeOptionalText(archivedInTx, { maxLength: 500 }),
            },
          });
          return null;
        }

        const createdByUserId = definition.createdByUserId;
        if (definition.householdId && definition.kind !== "transfer") {
          await ensureSplitCoversDate(definition.householdId, occurrence, tx);
        }
        const txData =
          definition.kind === "transfer"
            ? {
                userId: definition.userId,
                createdByUserId,
                updatedByUserId: createdByUserId,
                createdViaProxy: false,
                accountId: definition.accountId,
                transferToAccountId: definition.transferToAccountId!,
                categoryId: null,
                type: "transfer" as const,
                title: definition.title,
                description: definition.description,
                amountMinor: definition.amountMinor,
                currency: definition.currency,
                effectiveAt: occurrence,
                householdId: null,
              }
            : {
                userId: definition.userId,
                createdByUserId,
                updatedByUserId: createdByUserId,
                createdViaProxy: createdByUserId !== definition.userId,
                accountId: definition.accountId,
                categoryId: definition.categoryId!,
                type: definition.kind as "income" | "expense",
                title: definition.title,
                description: definition.description,
                amountMinor: definition.amountMinor,
                currency: definition.currency,
                effectiveAt: occurrence,
                householdId: definition.householdId,
                splitOverride: definition.splitOverride ?? undefined,
              };

        const txRow = await tx.transaction.create({ data: txData });
        if (definition.householdId && definition.splitOverride) {
          await replaceTransactionSplitShares(
            tx,
            txRow.id,
            definition.householdId,
            definition.splitOverride as ShareBpsInput[],
          );
        }

        await tx.recurringOccurrence.create({
          data: {
            definitionId: definition.id,
            yearMonth,
            transactionId: txRow.id,
          },
        });

        if (definition.householdId) {
          await markSettlementsStaleForHouseholdMonth(tx, definition.householdId, occurrence);
        }

        await tx.recurringDefinition.update({
          where: { id: definition.id },
          data: { generationWarning: null },
        });

        return txRow;
      });
    } catch (err) {
      if (!isUniqueViolation(err)) {
        throw err;
      }
    }

    if (created) {
      createdCount += 1;
    } else if (!warningSet) {
      const refreshed = await db.recurringDefinition.findUnique({
        where: { id: definition.id },
        select: { generationWarning: true },
      });
      if (refreshed?.generationWarning) {
        warningSet = true;
      } else {
        skippedCount += 1;
      }
    }
  }

  return { createdCount, skippedCount, warningSet };
}

export type RecurringRunCountsWithFailures = RecurringRunCounts & {
  failedCount: number;
  failedDefinitionIds: string[];
};

export async function runAllDueRecurring(
  now = new Date(),
): Promise<RecurringRunCountsWithFailures> {
  const definitions = await prisma.recurringDefinition.findMany({
    where: {
      active: true,
      deletedAt: null,
    },
  });

  let createdCount = 0;
  let skippedCount = 0;
  let warningCount = 0;
  let failedCount = 0;
  const failedDefinitionIds: string[] = [];

  for (const definition of definitions) {
    try {
      const result = await processDueMonthsForDefinition(definition, now, prisma);
      createdCount += result.createdCount;
      skippedCount += result.skippedCount;
      if (result.warningSet) {
        warningCount += 1;
      }
    } catch (err) {
      failedCount += 1;
      failedDefinitionIds.push(definition.id);
      logError("recurring definition failed", {
        definitionId: definition.id,
        err,
      });
    }
  }

  return { createdCount, skippedCount, warningCount, failedCount, failedDefinitionIds };
}
