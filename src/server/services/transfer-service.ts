import type { Transaction } from "@/src/generated/prisma/client";
import { prisma } from "@/src/server/db/prisma";
import { sanitizeOptionalText, sanitizeText } from "@/src/server/api/sanitize";
import { ServiceError } from "@/src/server/api/service-error";
import { assertPositiveMinor } from "@/src/server/domain/money";
import { MoneyMinorSchema } from "@/src/lib/schemas";

export type CreateTransferInput = {
  fromAccountId: string;
  toAccountId: string;
  amountMinor: string | number | bigint;
  title: string;
  description?: string | null;
  effectiveAt: string | Date;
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

export async function createTransfer(
  userId: string,
  input: CreateTransferInput,
): Promise<Transaction> {
  if (input.fromAccountId === input.toAccountId) {
    throw new ServiceError("validation_error", "fromAccountId and toAccountId must differ");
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
      throw new ServiceError("validation_error", "Set your currency before creating a transfer");
    }

    const fromAccount = await db.account.findFirst({
      where: { id: input.fromAccountId, userId, archivedAt: null },
    });
    if (!fromAccount) {
      throw new ServiceError("not_found", "Source account not found");
    }

    const toAccount = await db.account.findFirst({
      where: { id: input.toAccountId, userId, archivedAt: null },
    });
    if (!toAccount) {
      throw new ServiceError("not_found", "Destination account not found");
    }

    if (fromAccount.currency !== toAccount.currency) {
      throw new ServiceError("validation_error", "Accounts must share the same currency");
    }
    if (fromAccount.currency !== user.currency) {
      throw new ServiceError("validation_error", "Account currency mismatch");
    }

    return db.transaction.create({
      data: {
        userId,
        createdByUserId: userId,
        updatedByUserId: userId,
        createdViaProxy: false,
        accountId: fromAccount.id,
        transferToAccountId: toAccount.id,
        categoryId: null,
        type: "transfer",
        title,
        description: description ?? null,
        amountMinor,
        currency: user.currency,
        effectiveAt,
        householdId: null,
      },
    });
  });
}

export async function voidTransfer(userId: string, transactionId: string): Promise<Transaction> {
  const existing = await prisma.transaction.findFirst({
    where: { id: transactionId, userId },
  });
  if (!existing) {
    throw new ServiceError("not_found", "Transaction not found");
  }
  if (existing.type !== "transfer") {
    throw new ServiceError("validation_error", "Not a transfer transaction");
  }
  if (existing.voidedAt) {
    return existing;
  }

  return prisma.transaction.update({
    where: { id: transactionId },
    data: { voidedAt: new Date(), updatedByUserId: userId },
  });
}
