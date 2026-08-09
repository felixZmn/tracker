import type { Prisma, Transaction, TransactionType } from "@prisma/client";
import { prisma } from "@/src/server/db/prisma";
import { sanitizeOptionalText, sanitizeText } from "@/src/server/api/sanitize";
import { ServiceError } from "@/src/server/api/service-error";
import { assertPositiveMinor } from "@/src/server/domain/money";
import { assertSharesSumToTotal } from "@/src/server/domain/split";
import { MoneyMinorSchema, YearMonthSchema } from "@/src/lib/schemas";
import { utcMonthRange } from "@/src/server/api/serialize";
import { voidTransfer } from "@/src/server/services/transfer-service";
import { getEffectiveShares } from "@/src/server/services/household-service";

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
  splitOverride?: SplitShareInput[] | null;
};

export type UpdateTransactionInput = {
  title?: string;
  description?: string | null;
  amountMinor?: string | number | bigint;
  accountId?: string;
  categoryId?: string;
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

export async function listTransactions(
  userId: string,
  yearMonth?: string,
): Promise<Transaction[]> {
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
    orderBy: [{ effectiveAt: "desc" }, { createdAt: "desc" }],
  });
}

export async function getTransactionForUser(
  userId: string,
  transactionId: string,
): Promise<Transaction> {
  const tx = await prisma.transaction.findFirst({
    where: { id: transactionId, userId },
  });
  if (!tx) {
    throw new ServiceError("not_found", "Transaction not found");
  }
  return tx;
}

export async function createTransaction(
  userId: string,
  input: CreateTransactionInput,
): Promise<Transaction> {
  if (input.type !== "income" && input.type !== "expense") {
    throw new ServiceError("validation_error", "type must be income or expense");
  }

  const title = sanitizeText(input.title, { maxLength: 200 });
  const description = sanitizeOptionalText(input.description ?? undefined, {
    maxLength: 2000,
  });
  const amountMinor = parseAmountMinor(input.amountMinor);
  const effectiveAt = parseEffectiveAt(input.effectiveAt);

  return prisma.$transaction(async (db) => {
    const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.currency) {
      throw new ServiceError(
        "validation_error",
        "Set your currency before creating a transaction",
      );
    }

    const account = await db.account.findFirst({
      where: { id: input.accountId, userId, archivedAt: null },
    });
    if (!account) {
      throw new ServiceError("not_found", "Account not found");
    }
    if (account.currency !== user.currency) {
      throw new ServiceError("validation_error", "Account currency mismatch");
    }

    const category = await db.category.findFirst({
      where: { id: input.categoryId, userId, archivedAt: null },
    });
    if (!category) {
      throw new ServiceError("not_found", "Category not found");
    }
    if (category.kind !== input.type) {
      throw new ServiceError(
        "validation_error",
        "Category kind must match transaction type",
      );
    }

    let householdId: string | null = null;
    let splitOverride: SplitShareInput[] | null = null;
    if (input.householdId) {
      const membership = await db.householdMembership.findFirst({
        where: {
          householdId: input.householdId,
          userId,
          status: "active",
        },
        include: { household: true },
      });
      if (!membership) {
        throw new ServiceError("forbidden", "Not a household member");
      }
      if (membership.household.currency !== user.currency) {
        throw new ServiceError(
          "validation_error",
          "Household currency must match your currency",
        );
      }
      if (account.currency !== membership.household.currency) {
        throw new ServiceError(
          "validation_error",
          "Account currency must match household currency",
        );
      }
      householdId = input.householdId;
      if (input.splitOverride?.length) {
        try {
          assertSharesSumToTotal(input.splitOverride);
        } catch (e) {
          throw new ServiceError(
            "validation_error",
            e instanceof Error ? e.message : "Invalid split override",
          );
        }
        splitOverride = input.splitOverride;
      } else {
        // Fail fast if no default split covers this transaction date.
        await getEffectiveShares(householdId, effectiveAt, db);
      }
    }

    const created = await db.transaction.create({
      data: {
        userId,
        accountId: account.id,
        categoryId: category.id,
        type: input.type as TransactionType,
        title,
        description: description ?? null,
        amountMinor,
        currency: user.currency,
        effectiveAt,
        householdId,
        splitOverride: splitOverride ?? undefined,
      },
    });

    // Lock currency on first personal (non-settlement) transaction.
    if (!user.currencyLocked) {
      await db.user.update({
        where: { id: userId },
        data: { currencyLocked: true },
      });
    }

    return created;
  });
}

export async function updateTransaction(
  userId: string,
  transactionId: string,
  input: UpdateTransactionInput,
): Promise<Transaction> {
  return prisma.$transaction(async (db) => {
    const existing = await db.transaction.findFirst({
      where: { id: transactionId, userId, voidedAt: null },
    });
    if (!existing) {
      throw new ServiceError("not_found", "Transaction not found");
    }
    if (existing.type === "settlement") {
      throw new ServiceError("conflict", "Settlement transactions cannot be edited");
    }
    if (existing.type === "transfer") {
      throw new ServiceError("conflict", "Transfer transactions cannot be edited");
    }

    const data: {
      title?: string;
      description?: string | null;
      amountMinor?: bigint;
      accountId?: string;
      categoryId?: string;
      effectiveAt?: Date;
      householdId?: string | null;
      splitOverride?: SplitShareInput[] | null;
    } = {};

    if (input.title !== undefined) {
      data.title = sanitizeText(input.title, { maxLength: 200 });
    }
    if (input.description !== undefined) {
      if (input.description === null) {
        data.description = null;
      } else {
        data.description =
          sanitizeOptionalText(input.description, { maxLength: 2000 }) ?? null;
      }
    }
    if (input.amountMinor !== undefined) {
      data.amountMinor = parseAmountMinor(input.amountMinor);
    }
    if (input.effectiveAt !== undefined) {
      data.effectiveAt = parseEffectiveAt(input.effectiveAt);
    }
    if (input.accountId !== undefined) {
      const account = await db.account.findFirst({
        where: { id: input.accountId, userId, archivedAt: null },
      });
      if (!account) {
        throw new ServiceError("not_found", "Account not found");
      }
      data.accountId = account.id;
    }
    if (input.categoryId !== undefined) {
      const category = await db.category.findFirst({
        where: { id: input.categoryId, userId, archivedAt: null },
      });
      if (!category) {
        throw new ServiceError("not_found", "Category not found");
      }
      if (category.kind !== existing.type) {
        throw new ServiceError(
          "validation_error",
          "Category kind must match transaction type",
        );
      }
      data.categoryId = category.id;
    }
    if (input.householdId !== undefined) {
      if (input.householdId === null) {
        data.householdId = null;
        data.splitOverride = null;
      } else {
        const membership = await db.householdMembership.findFirst({
          where: {
            householdId: input.householdId,
            userId,
            status: "active",
          },
        });
        if (!membership) {
          throw new ServiceError("forbidden", "Not a household member");
        }
        data.householdId = input.householdId;
      }
    }
    if (input.splitOverride !== undefined) {
      if (input.splitOverride === null) {
        data.splitOverride = null;
      } else {
        try {
          assertSharesSumToTotal(input.splitOverride);
        } catch (e) {
          throw new ServiceError(
            "validation_error",
            e instanceof Error ? e.message : "Invalid split override",
          );
        }
        data.splitOverride = input.splitOverride;
      }
    }

    const householdIdForStale = data.householdId ?? existing.householdId;
    const effectiveForStale = data.effectiveAt ?? existing.effectiveAt;
    if (householdIdForStale) {
      const year = effectiveForStale.getUTCFullYear();
      const month = String(effectiveForStale.getUTCMonth() + 1).padStart(2, "0");
      const yearMonth = `${year}-${month}`;
      await db.settlement.updateMany({
        where: {
          householdId: householdIdForStale,
          yearMonth,
          status: "active",
        },
        data: { status: "stale" },
      });
      if (existing.householdId && existing.householdId !== householdIdForStale) {
        const y2 = existing.effectiveAt.getUTCFullYear();
        const m2 = String(existing.effectiveAt.getUTCMonth() + 1).padStart(2, "0");
        await db.settlement.updateMany({
          where: {
            householdId: existing.householdId,
            yearMonth: `${y2}-${m2}`,
            status: "active",
          },
          data: { status: "stale" },
        });
      }
    }

    return db.transaction.update({
      where: { id: transactionId },
      data: data as Prisma.TransactionUncheckedUpdateInput,
    });
  });
}

export async function deleteTransaction(
  userId: string,
  transactionId: string,
): Promise<void> {
  const existing = await prisma.transaction.findFirst({
    where: { id: transactionId, userId, voidedAt: null },
  });
  if (!existing) {
    throw new ServiceError("not_found", "Transaction not found");
  }
  if (existing.type === "transfer") {
    await voidTransfer(userId, transactionId);
    return;
  }

  await prisma.$transaction(async (db) => {
    if (existing.type === "settlement") {
      throw new ServiceError("conflict", "Settlement transactions cannot be deleted");
    }

    if (existing.householdId) {
      const year = existing.effectiveAt.getUTCFullYear();
      const month = String(existing.effectiveAt.getUTCMonth() + 1).padStart(2, "0");
      const yearMonth = `${year}-${month}`;
      await db.settlement.updateMany({
        where: {
          householdId: existing.householdId,
          yearMonth,
          status: "active",
        },
        data: { status: "stale" },
      });
    }

    await db.transaction.delete({ where: { id: transactionId } });
  });
}
