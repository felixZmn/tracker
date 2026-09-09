import type { Account } from "@/src/generated/prisma/client";
import { prisma } from "@/src/server/db/prisma";
import { sanitizeText } from "@/src/server/api/sanitize";
import { ServiceError } from "@/src/server/api/service-error";
import { MoneyMinorSchema } from "@/src/lib/schemas";
import {
  attachBalancesToAccounts,
  getBalancesOverview,
  type AccountWithBalance,
} from "@/src/server/services/balance-service";

export async function listAccounts(userId: string): Promise<Account[]> {
  return prisma.account.findMany({
    where: { userId, archivedAt: null },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
}

export async function listAccountsWithBalances(
  userId: string,
): Promise<{ accounts: AccountWithBalance[]; currency: string; totalBalanceMinor: bigint }> {
  const accounts = await listAccounts(userId);
  const withBalances = await attachBalancesToAccounts(userId, accounts);
  const overview = await getBalancesOverview(userId);
  return {
    accounts: withBalances,
    currency: overview.currency,
    totalBalanceMinor: overview.totalBalanceMinor,
  };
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
  openingBalanceMinor?: string | number | bigint;
};

export type PatchAccountInput = {
  name?: string;
  openingBalanceMinor?: string | number | bigint;
};

function parseOpeningBalance(raw: string | number | bigint | undefined): bigint {
  if (raw === undefined) {
    return 0n;
  }
  const parsed = MoneyMinorSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ServiceError(
      "validation_error",
      "openingBalanceMinor must be an integer string",
    );
  }
  return parsed.data;
}

export async function createAccount(
  userId: string,
  input: CreateAccountInput,
): Promise<AccountWithBalance> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!user.currency) {
    throw new ServiceError(
      "validation_error",
      "Set your currency before creating an account",
    );
  }

  const name = sanitizeText(input.name, { maxLength: 120 });
  const makeDefault = input.isDefault === true;
  const openingBalanceMinor = parseOpeningBalance(input.openingBalanceMinor);

  const account = await prisma.$transaction(async (tx) => {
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
        openingBalanceMinor,
      },
    });
  });

  const [withBalance] = await attachBalancesToAccounts(userId, [account]);
  return withBalance!;
}

export async function patchAccount(
  userId: string,
  accountId: string,
  input: PatchAccountInput,
): Promise<AccountWithBalance> {
  const existing = await prisma.account.findFirst({
    where: { id: accountId, userId, archivedAt: null },
  });
  if (!existing) {
    throw new ServiceError("not_found", "Account not found");
  }

  const data: { name?: string; openingBalanceMinor?: bigint } = {};
  if (input.name !== undefined) {
    data.name = sanitizeText(input.name, { maxLength: 120 });
  }
  if (input.openingBalanceMinor !== undefined) {
    data.openingBalanceMinor = parseOpeningBalance(input.openingBalanceMinor);
  }

  const account = await prisma.account.update({
    where: { id: accountId },
    data,
  });

  const [withBalance] = await attachBalancesToAccounts(userId, [account]);
  return withBalance!;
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
