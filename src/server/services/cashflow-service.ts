import { prisma } from "@/src/server/db/prisma";
import { YearMonthSchema } from "@/src/lib/schemas";
import { ServiceError } from "@/src/server/api/service-error";
import { moneyToString, utcMonthRange } from "@/src/server/api/serialize";

export type CashflowNode = {
  label: string;
  amountMinor: string;
};

export type CashflowOverview = {
  yearMonth: string;
  currency: string;
  incomeTotalMinor: string;
  expenseTotalMinor: string;
  leftoverMinor: string;
  incomes: CashflowNode[];
  expenses: CashflowNode[];
};

/**
 * Aggregate personal cashflow for a UTC calendar month.
 * leftover = incomeTotal - expenseTotal (may be negative).
 * Settlement txs are excluded from the Sankey overview.
 */
export async function getCashflowOverview(
  userId: string,
  yearMonth: string,
): Promise<CashflowOverview> {
  const ym = YearMonthSchema.safeParse(yearMonth);
  if (!ym.success) {
    throw new ServiceError("validation_error", "yearMonth must be YYYY-MM");
  }

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const currency = user.currency ?? "XXX";
  const { start, end } = utcMonthRange(ym.data);

  const txs = await prisma.transaction.findMany({
    where: {
      userId,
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
    currency,
    incomeTotalMinor: moneyToString(incomeTotal),
    expenseTotalMinor: moneyToString(expenseTotal),
    leftoverMinor: leftover.toString(),
    incomes: toNodes(incomeByLabel),
    expenses: toNodes(expenseByLabel),
  };
}

/** Pure helper for unit tests: sum income/expense and leftover from minor amounts. */
export function computeCashflowTotals(
  incomes: bigint[],
  expenses: bigint[],
): { incomeTotal: bigint; expenseTotal: bigint; leftover: bigint } {
  const incomeTotal = incomes.reduce((a, b) => a + b, 0n);
  const expenseTotal = expenses.reduce((a, b) => a + b, 0n);
  return {
    incomeTotal,
    expenseTotal,
    leftover: incomeTotal - expenseTotal,
  };
}

export { utcMonthRange };
