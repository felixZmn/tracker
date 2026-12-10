import type { Prisma, Transaction, TransactionType } from "@/src/generated/prisma/client";
import { prisma } from "@/src/server/db/prisma";
import { SanitizeError, sanitizeOptionalText, sanitizeText } from "@/src/server/api/sanitize";
import { ServiceError } from "@/src/server/api/service-error";
import { assertPositiveMinor } from "@/src/server/domain/money";
import { MoneyMinorSchema, YearMonthSchema } from "@/src/lib/schemas";
import { utcMonthRange } from "@/src/server/api/serialize";
import { voidTransfer } from "@/src/server/services/transfer-service";
import {
  ensureSplitCoversDate,
  getEffectiveShares,
} from "@/src/server/services/household-service";
import {
  assertActiveCoMembers,
  assertCanSharedListMutate,
} from "@/src/server/services/household-proxy-authz";
import {
  assertSplitOverrideValid,
  replaceTransactionSplitShares,
} from "@/src/server/services/split-override";

export type SplitShareInput = { userId: string; shareBps: number };

export type CreateTransactionInput = {
  type: "income" | "expense";
  title: string;
  description?: string | null;
  amountMinor: string | number | bigint;
  accountId: string;
  categoryId: string;
  effectiveAt: string | Date;
  householdId?: string | null;
  ownerUserId?: string | null;
  splitOverride?: SplitShareInput[] | null;
};

export type UpdateTransactionInput = {
  title?: string;
  description?: string | null;
  amountMinor?: string | number | bigint;
  accountId?: string;
  transferToAccountId?: string;
  categoryId?: string | null;
  effectiveAt?: string | Date;
  householdId?: string | null;
  splitOverride?: SplitShareInput[] | null;
};

function parseAmountMinor(raw: string | number | bigint): bigint {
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

function parseEffectiveAt(raw: string | Date): Date {
  const date = raw instanceof Date ? raw : new Date(raw);
  if (Number.isNaN(date.getTime())) {
    throw new ServiceError("validation_error", "effectiveAt must be a valid date-time");
  }
  return date;
}

function parseTitle(raw: string): string {
  try {
    return sanitizeText(raw, { maxLength: 200 });
  } catch (error) {
    if (error instanceof SanitizeError) {
      throw new ServiceError("validation_error", error.message);
    }
    throw error;
  }
}

const occurrenceInclude = { recurringOccurrence: { select: { id: true } } } as const;

async function requireOwnerAccount(
  db: Prisma.TransactionClient,
  accountId: string,
  ownerUserId: string,
  currency: string,
  missingCode: "not_found" | "validation_error",
) {
  const account = await db.account.findFirst({
    where: { id: accountId, userId: ownerUserId },
  });
  if (!account) {
    throw new ServiceError(missingCode, "Account not found");
  }
  if (account.archivedAt) {
    throw new ServiceError("validation_error", "Account is archived");
  }
  if (account.currency !== currency) {
    throw new ServiceError("validation_error", "Account currency mismatch");
  }
  return account;
}

async function markSettlementsStale(
  db: Prisma.TransactionClient,
  householdId: string,
  effectiveAt: Date,
) {
  const year = effectiveAt.getUTCFullYear();
  const month = String(effectiveAt.getUTCMonth() + 1).padStart(2, "0");
  const yearMonth = `${year}-${month}`;
  await db.settlement.updateMany({
    where: { householdId, yearMonth, status: "active" },
    data: { status: "stale" },
  });
}

export async function listTransactions(userId: string, yearMonth?: string) {
  let effectiveAtFilter: { gte: Date; lt: Date } | undefined;
  if (yearMonth) {
    const ym = YearMonthSchema.safeParse(yearMonth);
    if (!ym.success) {
      throw new ServiceError("validation_error", "yearMonth must be YYYY-MM");
    }
    const { start, end } = utcMonthRange(ym.data);
    effectiveAtFilter = { gte: start, lt: end };
  }

  return prisma.transaction.findMany({
    where: {
      userId,
      voidedAt: null,
      ...(effectiveAtFilter ? { effectiveAt: effectiveAtFilter } : {}),
    },
    include: {
      user: { select: { id: true, displayName: true, email: true } },
      createdBy: { select: { id: true, displayName: true, email: true } },
      updatedBy: { select: { id: true, displayName: true, email: true } },
      recurringOccurrence: { select: { id: true } },
    },
    orderBy: [{ effectiveAt: "desc" }, { createdAt: "desc" }],
  });
}

/** GET by id: owner or shared-list mutate gate (same as PATCH/DELETE). */
export async function getTransactionForActor(
  actorUserId: string,
  transactionId: string,
) {
  const tx = await prisma.transaction.findFirst({
    where: { id: transactionId, voidedAt: null },
    include: {
      user: { select: { id: true, displayName: true, email: true } },
      createdBy: { select: { id: true, displayName: true, email: true } },
      updatedBy: { select: { id: true, displayName: true, email: true } },
      recurringOccurrence: { select: { id: true } },
    },
  });
  if (!tx) {
    throw new ServiceError("not_found", "Transaction not found");
  }
  await assertCanSharedListMutate(actorUserId, tx);
  return tx;
}

/** Backward-compatible name for existing callers. */
export const getTransactionForUser = getTransactionForActor;

export async function createTransaction(
  actorUserId: string,
  input: CreateTransactionInput,
): Promise<Transaction> {
  if (input.type !== "income" && input.type !== "expense") {
    throw new ServiceError("validation_error", "type must be income or expense");
  }

  const ownerUserId = input.ownerUserId?.trim() || actorUserId;
  const isProxy = ownerUserId !== actorUserId;

  if (isProxy) {
    if (input.type !== "expense") {
      throw new ServiceError(
        "validation_error",
        "Only expenses can be created for another household member",
      );
    }
    if (!input.householdId) {
      throw new ServiceError(
        "validation_error",
        "householdId is required when creating an expense for another member",
      );
    }
  }

  const title = sanitizeText(input.title, { maxLength: 200 });
  const description = sanitizeOptionalText(input.description ?? undefined, {
    maxLength: 2000,
  });
  const amountMinor = parseAmountMinor(input.amountMinor);
  const effectiveAt = parseEffectiveAt(input.effectiveAt);

  return prisma.$transaction(async (db) => {
    if (isProxy && input.householdId) {
      await assertActiveCoMembers(actorUserId, ownerUserId, input.householdId);
    }

    const owner = await db.user.findUniqueOrThrow({ where: { id: ownerUserId } });
    if (!owner.currency) {
      throw new ServiceError(
        "validation_error",
        isProxy
          ? "Designated owner must have a currency set"
          : "Set your currency before creating a transaction",
      );
    }

    const account = await db.account.findFirst({
      where: { id: input.accountId, userId: ownerUserId, archivedAt: null },
    });
    if (!account) {
      throw new ServiceError("not_found", "Account not found");
    }
    if (account.currency !== owner.currency) {
      throw new ServiceError("validation_error", "Account currency mismatch");
    }

    const category = await db.category.findFirst({
      where: { id: input.categoryId, userId: ownerUserId, archivedAt: null },
    });
    if (!category) {
      throw new ServiceError("not_found", "Category not found");
    }
    if (category.kind !== input.type) {
      throw new ServiceError("validation_error", "Category kind must match transaction type");
    }

    let householdId: string | null = null;
    let splitOverride: SplitShareInput[] | null = null;
    if (input.householdId) {
      const membership = await db.householdMembership.findFirst({
        where: {
          householdId: input.householdId,
          userId: ownerUserId,
          status: "active",
        },
        include: { household: true },
      });
      if (!membership) {
        throw new ServiceError("forbidden", "Not a household member");
      }
      // Actor must also be active member when tagging (self or proxy).
      if (!isProxy) {
        const actorMembership = await db.householdMembership.findFirst({
          where: {
            householdId: input.householdId,
            userId: actorUserId,
            status: "active",
          },
        });
        if (!actorMembership) {
          throw new ServiceError("forbidden", "Not a household member");
        }
      }
      if (membership.household.currency !== owner.currency) {
        throw new ServiceError("validation_error", "Household currency must match your currency");
      }
      if (account.currency !== membership.household.currency) {
        throw new ServiceError(
          "validation_error",
          "Account currency must match household currency",
        );
      }
      householdId = input.householdId;
      if (input.splitOverride?.length) {
        await assertSplitOverrideValid(householdId, input.splitOverride, db);
        splitOverride = input.splitOverride;
      } else {
        await ensureSplitCoversDate(householdId, effectiveAt, db);
        await getEffectiveShares(householdId, effectiveAt, db);
      }
    }

    const created = await db.transaction.create({
      data: {
        userId: ownerUserId,
        createdByUserId: actorUserId,
        updatedByUserId: actorUserId,
        createdViaProxy: isProxy,
        accountId: account.id,
        categoryId: category.id,
        type: input.type as TransactionType,
        title,
        description: description ?? null,
        amountMinor,
        currency: owner.currency,
        effectiveAt,
        householdId,
        splitOverride: splitOverride ?? undefined,
      },
    });

    await replaceTransactionSplitShares(
      db,
      created.id,
      householdId,
      splitOverride,
    );

    if (!owner.currencyLocked) {
      await db.user.update({
        where: { id: ownerUserId },
        data: { currencyLocked: true },
      });
    }

    return created;
  });
}

export async function updateTransaction(
  actorUserId: string,
  transactionId: string,
  input: UpdateTransactionInput,
): Promise<Transaction> {
  return prisma.$transaction(async (db) => {
    const existing = await db.transaction.findFirst({
      where: { id: transactionId, voidedAt: null },
      include: occurrenceInclude,
    });
    if (!existing) {
      throw new ServiceError("not_found", "Transaction not found");
    }
    await assertCanSharedListMutate(actorUserId, existing);

    if (existing.type === "settlement") {
      throw new ServiceError("conflict", "Settlement transactions cannot be edited");
    }
    if (existing.type === "transfer") {
      if (!existing.recurringOccurrence) {
        throw new ServiceError("conflict", "Transfer transactions cannot be edited");
      }
      if (input.categoryId !== undefined) {
        throw new ServiceError("validation_error", "Transfers have no category");
      }
      if (input.householdId !== undefined) {
        throw new ServiceError("validation_error", "Transfers are not household transactions");
      }
      if (input.splitOverride !== undefined) {
        throw new ServiceError("validation_error", "splitOverride is not allowed for transfers");
      }

      const data: {
        title?: string;
        description?: string | null;
        amountMinor?: bigint;
        accountId?: string;
        transferToAccountId?: string;
        effectiveAt?: Date;
        updatedByUserId: string;
      } = { updatedByUserId: actorUserId };

      if (input.title !== undefined) data.title = parseTitle(input.title);
      if (input.description !== undefined) {
        data.description =
          input.description === null
            ? null
            : (sanitizeOptionalText(input.description, { maxLength: 2000 }) ?? null);
      }
      if (input.amountMinor !== undefined) data.amountMinor = parseAmountMinor(input.amountMinor);
      if (input.effectiveAt !== undefined) data.effectiveAt = parseEffectiveAt(input.effectiveAt);

      const nextFrom = input.accountId ?? existing.accountId;
      const nextTo = input.transferToAccountId ?? existing.transferToAccountId;
      if (!nextTo) {
        throw new ServiceError("validation_error", "transferToAccountId is required for transfers");
      }
      if (nextFrom === nextTo) {
        throw new ServiceError("validation_error", "fromAccountId and toAccountId must differ");
      }
      if (input.accountId !== undefined || input.transferToAccountId !== undefined) {
        const from = await requireOwnerAccount(
          db,
          nextFrom,
          existing.userId,
          existing.currency,
          "validation_error",
        );
        const to = await requireOwnerAccount(
          db,
          nextTo,
          existing.userId,
          existing.currency,
          "validation_error",
        );
        data.accountId = from.id;
        data.transferToAccountId = to.id;
      }

      return db.transaction.update({
        where: { id: transactionId },
        data,
        include: occurrenceInclude,
      });
    }

    if (input.transferToAccountId !== undefined) {
      throw new ServiceError(
        "validation_error",
        "transferToAccountId is only valid for transfers",
      );
    }

    const ownerUserId = existing.userId;

    const data: {
      title?: string;
      description?: string | null;
      amountMinor?: bigint;
      accountId?: string;
      categoryId?: string | null;
      effectiveAt?: Date;
      householdId?: string | null;
      splitOverride?: SplitShareInput[] | null;
      updatedByUserId: string;
    } = { updatedByUserId: actorUserId };

    if (input.title !== undefined) {
      data.title = parseTitle(input.title);
    }
    if (input.description !== undefined) {
      if (input.description === null) {
        data.description = null;
      } else {
        data.description = sanitizeOptionalText(input.description, { maxLength: 2000 }) ?? null;
      }
    }
    if (input.amountMinor !== undefined) {
      data.amountMinor = parseAmountMinor(input.amountMinor);
    }
    if (input.effectiveAt !== undefined) {
      data.effectiveAt = parseEffectiveAt(input.effectiveAt);
    }
    if (input.accountId !== undefined) {
      const account = await requireOwnerAccount(
        db,
        input.accountId,
        ownerUserId,
        existing.currency,
        "not_found",
      );
      data.accountId = account.id;
    }
    if (input.categoryId !== undefined) {
      if (input.categoryId === null) {
        data.categoryId = null;
      } else {
        const category = await db.category.findFirst({
          where: { id: input.categoryId, userId: ownerUserId },
        });
        if (!category) {
          throw new ServiceError("not_found", "Category not found");
        }
        if (category.archivedAt) {
          throw new ServiceError("validation_error", "Category is archived");
        }
        if (category.kind !== existing.type) {
          throw new ServiceError("validation_error", "Category kind must match transaction type");
        }
        data.categoryId = category.id;
      }
    }
    if (input.householdId !== undefined) {
      if (input.householdId === null) {
        data.householdId = null;
        data.splitOverride = null;
      } else {
        const membership = await db.householdMembership.findFirst({
          where: {
            householdId: input.householdId,
            userId: actorUserId,
            status: "active",
          },
          include: { household: true },
        });
        if (!membership) {
          throw new ServiceError("forbidden", "Not a household member");
        }
        const ownerMembership = await db.householdMembership.findFirst({
          where: {
            householdId: input.householdId,
            userId: ownerUserId,
            status: "active",
          },
        });
        if (!ownerMembership) {
          throw new ServiceError(
            "forbidden",
            "Designated owner is not an active member of this household",
          );
        }
        if (membership.household.currency !== existing.currency) {
          throw new ServiceError(
            "validation_error",
            "Household currency must match transaction currency",
          );
        }
        data.householdId = input.householdId;
      }
    }
    if (input.splitOverride !== undefined) {
      if (input.splitOverride === null) {
        data.splitOverride = null;
      } else {
        const householdForOverride =
          data.householdId !== undefined
            ? (data.householdId as string | null)
            : existing.householdId;
        if (!householdForOverride) {
          throw new ServiceError("validation_error", "splitOverride requires a household");
        }
        await assertSplitOverrideValid(householdForOverride, input.splitOverride, db);
        data.splitOverride = input.splitOverride;
      }
    }

    const householdIdForStale =
      data.householdId !== undefined ? data.householdId : existing.householdId;
    const effectiveForStale = data.effectiveAt ?? existing.effectiveAt;
    if (existing.householdId) {
      await markSettlementsStale(db, existing.householdId, existing.effectiveAt);
    }
    if (householdIdForStale) {
      const sameSettlementMonth =
        householdIdForStale === existing.householdId &&
        effectiveForStale.getUTCFullYear() === existing.effectiveAt.getUTCFullYear() &&
        effectiveForStale.getUTCMonth() === existing.effectiveAt.getUTCMonth();
      if (!sameSettlementMonth) {
        await markSettlementsStale(db, householdIdForStale, effectiveForStale);
      }
    }

    const updated = await db.transaction.update({
      where: { id: transactionId },
      data: data as Prisma.TransactionUncheckedUpdateInput,
      include: occurrenceInclude,
    });

    if (input.splitOverride !== undefined || input.householdId !== undefined) {
      await replaceTransactionSplitShares(
        db,
        updated.id,
        updated.householdId,
        updated.splitOverride as SplitShareInput[] | null,
      );
    }

    return updated;
  });
}

export async function deleteTransaction(actorUserId: string, transactionId: string): Promise<void> {
  const existing = await prisma.transaction.findFirst({
    where: { id: transactionId, voidedAt: null },
  });
  if (!existing) {
    throw new ServiceError("not_found", "Transaction not found");
  }
  await assertCanSharedListMutate(actorUserId, existing);

  if (existing.type === "transfer") {
    if (existing.userId !== actorUserId) {
      throw new ServiceError("forbidden", "Not allowed to void this transfer");
    }
    await voidTransfer(actorUserId, transactionId);
    return;
  }

  await prisma.$transaction(async (db) => {
    if (existing.type === "settlement") {
      throw new ServiceError("conflict", "Settlement transactions cannot be deleted");
    }

    if (existing.householdId) {
      await markSettlementsStale(db, existing.householdId, existing.effectiveAt);
    }

    await db.transaction.update({
      where: { id: transactionId },
      data: {
        voidedAt: new Date(),
        updatedByUserId: actorUserId,
      },
    });
  });
}
