import { prisma } from "@/src/server/db/prisma";
import type { Prisma } from "@/src/generated/prisma/client";
import { YearMonthSchema } from "@/src/lib/schemas";
import { ServiceError } from "@/src/server/api/service-error";
import { moneyToString, utcMonthRange } from "@/src/server/api/serialize";
import { getHouseholdForMember } from "@/src/server/services/household-service";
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
    },
    orderBy: [{ effectiveAt: "desc" }, { createdAt: "desc" }],
  });
}

export { serializeTrendOverview, serializeCategoryTrendOverview, getPersonalTrends };
