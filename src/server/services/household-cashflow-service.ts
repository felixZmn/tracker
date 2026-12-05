import { prisma } from "@/src/server/db/prisma";
import type { Prisma } from "@/src/generated/prisma/client";
import { YearMonthSchema } from "@/src/lib/schemas";
import { ServiceError } from "@/src/server/api/service-error";
import { moneyToString, utcMonthRange } from "@/src/server/api/serialize";
import {
  getHouseholdForMember,
  householdMemberLabel,
} from "@/src/server/services/household-service";
import type { CashflowNode, CashflowOverview } from "@/src/server/services/cashflow-service";
import {
  buildMonthWindow,
  getPersonalTrends,
  serializeCategoryTrendOverview,
  serializeTrendOverview,
  type CategoryTrendOverview,
  type TrendOverview,
} from "@/src/server/services/trend-service";
import { aggregateCategoryExpenseTrends } from "@/src/server/domain/category-trends";

/** Non-voided household incomes and expenses in one UTC month. Shared by cashflow totals and the household list. */
export function householdMonthLedgerWhere(
  householdId: string,
  start: Date,
  end: Date,
): Prisma.TransactionWhereInput {
  return {
    householdId,
    voidedAt: null,
    type: { in: ["income", "expense"] },
    effectiveAt: { gte: start, lt: end },
  };
}

/** Expense half of the household month ledger. Same rows that make up the cashflow expense total. */
export function householdMonthExpenseWhere(
  householdId: string,
  start: Date,
  end: Date,
): Prisma.TransactionWhereInput {
  return {
    ...householdMonthLedgerWhere(householdId, start, end),
    type: "expense",
  };
}

export async function getHouseholdCashflowOverview(
  userId: string,
  householdId: string,
  yearMonth: string,
): Promise<CashflowOverview> {
  const ym = YearMonthSchema.safeParse(yearMonth);
  if (!ym.success) {
    throw new ServiceError("validation_error", "yearMonth must be YYYY-MM");
  }

  const household = await getHouseholdForMember(userId, householdId);
  const { start, end } = utcMonthRange(ym.data);

  const txs = await prisma.transaction.findMany({
    where: householdMonthLedgerWhere(householdId, start, end),
    include: { category: true },
    orderBy: { effectiveAt: "asc" },
  });

  let incomeTotal = 0n;
  let expenseTotal = 0n;
  const incomeByLabel = new Map<string, bigint>();
  const expenseByLabel = new Map<string, bigint>();

  for (const tx of txs) {
    const label = tx.category?.name ?? "Uncategorized";
    if (tx.type === "income") {
      incomeTotal += tx.amountMinor;
      incomeByLabel.set(label, (incomeByLabel.get(label) ?? 0n) + tx.amountMinor);
    } else if (tx.type === "expense") {
      expenseTotal += tx.amountMinor;
      expenseByLabel.set(label, (expenseByLabel.get(label) ?? 0n) + tx.amountMinor);
    }
  }

  const leftover = incomeTotal - expenseTotal;

  const toNodes = (map: Map<string, bigint>): CashflowNode[] =>
    [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, amountMinor]) => ({
        label,
        amountMinor: moneyToString(amountMinor),
      }));

  return {
    yearMonth: ym.data,
    currency: household.currency,
    incomeTotalMinor: moneyToString(incomeTotal),
    expenseTotalMinor: moneyToString(expenseTotal),
    leftoverMinor: leftover.toString(),
    incomes: toNodes(incomeByLabel),
    expenses: toNodes(expenseByLabel),
  };
}

export async function getHouseholdTrends(
  userId: string,
  householdId: string,
  endMonth: string,
  months = 6,
): Promise<TrendOverview> {
  const ym = YearMonthSchema.safeParse(endMonth);
  if (!ym.success) {
    throw new ServiceError("validation_error", "endMonth must be YYYY-MM");
  }

  const household = await getHouseholdForMember(userId, householdId);
  const window = buildMonthWindow(ym.data, months);
  const first = window[0]!;
  const last = window[window.length - 1]!;
  const { start } = utcMonthRange(first);
  const { end } = utcMonthRange(last);

  const txs = await prisma.transaction.findMany({
    where: {
      householdId,
      voidedAt: null,
      type: { in: ["income", "expense"] },
      effectiveAt: { gte: start, lt: end },
    },
    select: { type: true, amountMinor: true, effectiveAt: true },
  });

  const totals = new Map<string, { income: bigint; expense: bigint }>();
  for (const month of window) {
    totals.set(month, { income: 0n, expense: 0n });
  }

  for (const tx of txs) {
    const y = tx.effectiveAt.getUTCFullYear();
    const m = String(tx.effectiveAt.getUTCMonth() + 1).padStart(2, "0");
    const key = `${y}-${m}`;
    const bucket = totals.get(key);
    if (!bucket) continue;
    if (tx.type === "income") {
      bucket.income += tx.amountMinor;
    } else if (tx.type === "expense") {
      bucket.expense += tx.amountMinor;
    }
  }

  return {
    currency: household.currency,
    months: window.map((yearMonth) => {
      const bucket = totals.get(yearMonth)!;
      return {
        yearMonth,
        incomeTotalMinor: bucket.income,
        expenseTotalMinor: bucket.expense,
      };
    }),
  };
}

function utcYearMonthKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export async function getHouseholdCategoryTrends(
  userId: string,
  householdId: string,
  endMonth: string,
  months = 6,
): Promise<CategoryTrendOverview> {
  const ym = YearMonthSchema.safeParse(endMonth);
  if (!ym.success) {
    throw new ServiceError("validation_error", "endMonth must be YYYY-MM");
  }

  const household = await getHouseholdForMember(userId, householdId);
  const window = buildMonthWindow(ym.data, months);
  const first = window[0]!;
  const last = window[window.length - 1]!;
  const { start } = utcMonthRange(first);
  const { end } = utcMonthRange(last);

  const txs = await prisma.transaction.findMany({
    where: {
      householdId,
      voidedAt: null,
      type: "expense",
      effectiveAt: { gte: start, lt: end },
    },
    select: {
      amountMinor: true,
      effectiveAt: true,
      category: { select: { name: true } },
    },
  });

  const aggregated = aggregateCategoryExpenseTrends(
    txs.map((tx) => ({
      yearMonth: utcYearMonthKey(tx.effectiveAt),
      categoryLabel: tx.category?.name,
      amountMinor: tx.amountMinor,
    })),
    window,
    ym.data,
  );

  return {
    currency: household.currency,
    endMonth: ym.data,
    months: window,
    defaultCategoryLabel: aggregated.defaultCategoryLabel,
    categories: aggregated.categories,
  };
}

export async function listHouseholdTransactions(
  userId: string,
  householdId: string,
  yearMonth: string,
) {
  const ym = YearMonthSchema.safeParse(yearMonth);
  if (!ym.success) {
    throw new ServiceError("validation_error", "yearMonth must be YYYY-MM");
  }

  await getHouseholdForMember(userId, householdId);
  const { start, end } = utcMonthRange(ym.data);

  return prisma.transaction.findMany({
    where: householdMonthLedgerWhere(householdId, start, end),
    include: {
      user: { select: { id: true, displayName: true, email: true } },
      createdBy: { select: { id: true, displayName: true, email: true } },
      updatedBy: { select: { id: true, displayName: true, email: true } },
      recurringOccurrence: { select: { id: true } },
    },
    orderBy: [{ effectiveAt: "desc" }, { createdAt: "desc" }],
  });
}

export type SpendByMemberLine = {
  userId: string;
  label: string;
  amountMinor: bigint;
};

export type HouseholdSpendByMember = {
  yearMonth: string;
  currency: string;
  totalMinor: bigint;
  members: SpendByMemberLine[];
};

export async function getHouseholdSpendByMember(
  userId: string,
  householdId: string,
  yearMonth: string,
): Promise<HouseholdSpendByMember> {
  const ym = YearMonthSchema.safeParse(yearMonth);
  if (!ym.success) {
    throw new ServiceError("validation_error", "yearMonth must be YYYY-MM");
  }

  const household = await getHouseholdForMember(userId, householdId);
  const { start, end } = utcMonthRange(ym.data);

  const [expenses, memberships] = await Promise.all([
    prisma.transaction.findMany({
      where: householdMonthExpenseWhere(householdId, start, end),
      select: { userId: true, amountMinor: true },
    }),
    prisma.householdMembership.findMany({
      where: { householdId, status: "active" },
      include: {
        user: { select: { id: true, displayName: true, email: true } },
      },
    }),
  ]);

  const sums = new Map<string, bigint>();
  for (const expense of expenses) {
    sums.set(expense.userId, (sums.get(expense.userId) ?? 0n) + expense.amountMinor);
  }

  const activeIds = new Set(memberships.map((membership) => membership.userId));
  const people = new Map<string, { displayName: string | null; email: string | null }>();
  for (const membership of memberships) {
    people.set(membership.userId, {
      displayName: membership.user.displayName,
      email: membership.user.email,
    });
  }

  const formerIds = [...sums.entries()]
    .filter(([id, amount]) => !activeIds.has(id) && amount !== 0n)
    .map(([id]) => id);
  if (formerIds.length > 0) {
    const users = await prisma.user.findMany({
      where: { id: { in: formerIds } },
      select: { id: true, displayName: true, email: true },
    });
    for (const user of users) {
      people.set(user.id, { displayName: user.displayName, email: user.email });
    }
  }

  const lines = [...people.entries()].map(([id, user]) => ({
    userId: id,
    label: householdMemberLabel(user),
    amountMinor: sums.get(id) ?? 0n,
    email: user.email?.trim() ?? "",
  }));

  lines.sort((a, b) => {
    if (a.amountMinor !== b.amountMinor) return a.amountMinor > b.amountMinor ? -1 : 1;
    const byLabel = a.label.localeCompare(b.label);
    if (byLabel !== 0) return byLabel;
    const byEmail = a.email.localeCompare(b.email);
    if (byEmail !== 0) return byEmail;
    return a.userId.localeCompare(b.userId);
  });

  const totalMinor = lines.reduce((sum, line) => sum + line.amountMinor, 0n);

  return {
    yearMonth: ym.data,
    currency: household.currency,
    totalMinor,
    members: lines.map(({ userId: id, label, amountMinor }) => ({
      userId: id,
      label,
      amountMinor,
    })),
  };
}

export { serializeTrendOverview, serializeCategoryTrendOverview, getPersonalTrends };
