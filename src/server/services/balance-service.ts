import type { Account } from "@/src/generated/prisma/client";
import { prisma } from "@/src/server/db/prisma";
import {
  classifyTransactionForAccount,
  computeAccountBalance,
} from "@/src/server/domain/balance";
import { moneyToString } from "@/src/server/api/serialize";

export type AccountBalanceRow = {
  accountId: string;
  name: string;
  openingBalanceMinor: bigint;
  currentBalanceMinor: bigint;
};

export type BalancesOverview = {
  currency: string;
  totalBalanceMinor: bigint;
  accounts: AccountBalanceRow[];
};

export type AccountWithBalance = Account & {
  currentBalanceMinor: bigint;
};

async function loadBalanceTransactions(userId: string, accountIds: string[]) {
  if (accountIds.length === 0) {
    return [];
  }
  return prisma.transaction.findMany({
    where: {
      userId,
      OR: [
        { accountId: { in: accountIds } },
        { transferToAccountId: { in: accountIds } },
      ],
    },
    include: {
      settlementTransfer: {
        select: { fromUserId: true, toUserId: true },
      },
    },
  });
}

function computeCurrentBalance(
  accountId: string,
  openingBalanceMinor: bigint,
  txs: Awaited<ReturnType<typeof loadBalanceTransactions>>,
): bigint {
  const movements = txs
    .map((tx) =>
      classifyTransactionForAccount(
        {
          type: tx.type,
          userId: tx.userId,
          accountId: tx.accountId,
          transferToAccountId: tx.transferToAccountId,
          amountMinor: tx.amountMinor,
          voidedAt: tx.voidedAt,
          settlementTransfer: tx.settlementTransfer,
        },
        accountId,
      ),
    )
    .filter((m): m is NonNullable<typeof m> => m !== null);

  return computeAccountBalance(openingBalanceMinor, movements);
}

export async function getBalancesOverview(userId: string): Promise<BalancesOverview> {
  const accounts = await prisma.account.findMany({
    where: { userId, archivedAt: null },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
  const accountIds = accounts.map((a) => a.id);
  const txs = await loadBalanceTransactions(userId, accountIds);

  const rows: AccountBalanceRow[] = accounts.map((account) => ({
    accountId: account.id,
    name: account.name,
    openingBalanceMinor: account.openingBalanceMinor,
    currentBalanceMinor: computeCurrentBalance(
      account.id,
      account.openingBalanceMinor,
      txs,
    ),
  }));

  const currency = accounts[0]?.currency ?? "XXX";
  const totalBalanceMinor = rows.reduce((sum, r) => sum + r.currentBalanceMinor, 0n);

  return { currency, totalBalanceMinor, accounts: rows };
}

export async function attachBalancesToAccounts(
  userId: string,
  accounts: Account[],
): Promise<AccountWithBalance[]> {
  const accountIds = accounts.map((a) => a.id);
  const txs = await loadBalanceTransactions(userId, accountIds);

  return accounts.map((account) => ({
    ...account,
    currentBalanceMinor: computeCurrentBalance(
      account.id,
      account.openingBalanceMinor,
      txs,
    ),
  }));
}

export function serializeBalancesOverview(overview: BalancesOverview) {
  return {
    currency: overview.currency,
    totalBalanceMinor: moneyToString(overview.totalBalanceMinor),
    accounts: overview.accounts.map((a) => ({
      accountId: a.accountId,
      name: a.name,
      openingBalanceMinor: moneyToString(a.openingBalanceMinor),
      currentBalanceMinor: moneyToString(a.currentBalanceMinor),
    })),
  };
}
