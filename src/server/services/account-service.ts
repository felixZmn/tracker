import type { Account } from "@prisma/client";
import { prisma } from "@/src/server/db/prisma";
import { sanitizeText } from "@/src/server/api/sanitize";
import { ServiceError } from "@/src/server/api/service-error";

export async function listAccounts(userId: string): Promise<Account[]> {
  return prisma.account.findMany({
    where: { userId, archivedAt: null },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
}

export async function getAccountForUser(
  userId: string,
  accountId: string,
): Promise<Account> {
  const account = await prisma.account.findFirst({
    where: { id: accountId, userId },
  });
  if (!account) {
    throw new ServiceError("not_found", "Account not found");
  }
  return account;
}

export type CreateAccountInput = {
  name: string;
  isDefault?: boolean;
};

export async function createAccount(
  userId: string,
  input: CreateAccountInput,
): Promise<Account> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!user.currency) {
    throw new ServiceError(
      "validation_error",
      "Set your currency before creating an account",
    );
  }

  const name = sanitizeText(input.name, { maxLength: 120 });
  const makeDefault = input.isDefault === true;

  return prisma.$transaction(async (tx) => {
    if (makeDefault) {
      await tx.account.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
    }

    const existingCount = await tx.account.count({
      where: { userId, archivedAt: null },
    });

    return tx.account.create({
      data: {
        userId,
        name,
        currency: user.currency!,
        isDefault: makeDefault || existingCount === 0,
      },
    });
  });
}

export async function setDefaultAccount(
  userId: string,
  accountId: string,
): Promise<Account> {
  return prisma.$transaction(async (tx) => {
    const account = await tx.account.findFirst({
      where: { id: accountId, userId, archivedAt: null },
    });
    if (!account) {
      throw new ServiceError("not_found", "Account not found");
    }

    await tx.account.updateMany({
      where: { userId, isDefault: true },
      data: { isDefault: false },
    });

    return tx.account.update({
      where: { id: accountId },
      data: { isDefault: true },
    });
  });
}
