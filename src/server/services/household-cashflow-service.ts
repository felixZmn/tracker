import { prisma } from "@/src/server/db/prisma";
import { YearMonthSchema } from "@/src/lib/schemas";
import { ServiceError } from "@/src/server/api/service-error";
import { moneyToString, utcMonthRange } from "@/src/server/api/serialize";
import { getHouseholdForMember } from "@/src/server/services/household-service";
import type { CashflowNode, CashflowOverview } from "@/src/server/services/cashflow-service";
import {
  getPersonalTrends,
  serializeTrendOverview,
  type TrendOverview,
} from "@/src/server/services/trend-service";

function addUtcMonths(yearMonth: string, delta: number): string {
  const ym = YearMonthSchema.parse(yearMonth);
  const match = /^(\d{4})-(\d{2})$/.exec(ym);
  const year = Number(match![1]);
  const month = Number(match![2]);
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function buildMonthWindow(endMonth: string, months: number): string[] {
  const count = Math.min(Math.max(months, 1), 24);
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    result.push(addUtcMonths(endMonth, -i));
  }
  return result;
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
    where: {
      householdId,
      voidedAt: null,
      effectiveAt: { gte: start, lt: end },
      type: { in: ["income", "expense"] },
    },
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

export { serializeTrendOverview, getPersonalTrends };
