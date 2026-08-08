import type {
  Account,
  Category,
  Transaction,
  User,
} from "@prisma/client";

/** Serialize bigint minor units as decimal strings for JSON APIs. */
export function moneyToString(amountMinor: bigint): string {
  return amountMinor.toString();
}

export function serializeUser(user: User) {
  return {
    id: user.id,
    email: user.email ?? "",
    displayName: user.displayName ?? undefined,
    currency: user.currency ?? null,
    currencyLocked: user.currencyLocked,
  };
}

export function serializeAccount(
  account: Account & { currentBalanceMinor?: bigint },
) {
  return {
    id: account.id,
    name: account.name,
    currency: account.currency,
    isDefault: account.isDefault,
    openingBalanceMinor: moneyToString(account.openingBalanceMinor),
    ...(account.currentBalanceMinor !== undefined
      ? { currentBalanceMinor: moneyToString(account.currentBalanceMinor) }
      : {}),
  };
}

export function serializeCategory(category: Category) {
  return {
    id: category.id,
    name: category.name,
    kind: category.kind,
  };
}

export function serializeTransaction(tx: Transaction) {
  return {
    id: tx.id,
    type: tx.type,
    title: tx.title,
    description: tx.description,
    amountMinor: moneyToString(tx.amountMinor),
    currency: tx.currency,
    accountId: tx.accountId,
    transferToAccountId: tx.transferToAccountId,
    categoryId: tx.categoryId,
    effectiveAt: tx.effectiveAt.toISOString(),
    householdId: tx.householdId,
    splitOverride: tx.splitOverride ?? null,
    voidedAt: tx.voidedAt?.toISOString() ?? null,
  };
}

/** UTC calendar month [start, end) for yearMonth YYYY-MM. */
export function utcMonthRange(yearMonth: string): { start: Date; end: Date } {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(yearMonth);
  if (!match) {
    throw new Error("invalid yearMonth");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
  return { start, end };
}

export function currentUtcYearMonth(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}
