import { prisma } from "@/src/server/db/prisma";
import { YearMonthSchema } from "@/src/lib/schemas";
import { ServiceError } from "@/src/server/api/service-error";
import { moneyToString, utcMonthRange } from "@/src/server/api/serialize";
import {
  classifySettlementDirection,
  computePersonalCashflowTotals,
  settlementCashflowLabel,
} from "@/src/server/domain/cashflow";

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
 * leftover = (ordinary income + settlements received) − (ordinary expense + settlements paid).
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
      type: { in: ["income", "expense", "settlement"] },
    },
    include: {
      category: true,
      household: { select: { name: true } },
      settlementTransfer: { select: { fromUserId: true, toUserId: true } },
    },
    orderBy: { effectiveAt: "asc" },
  });

  let ordinaryIncome = 0n;
  let ordinaryExpense = 0n;
  const incomeByLabel = new Map<string, bigint>();
  const expenseByLabel = new Map<string, bigint>();
  const receivedByHousehold = new Map<string, bigint>();
  const paidByHousehold = new Map<string, bigint>();
  const householdNames = new Map<string, string | null>();

  for (const tx of txs) {
    if (tx.type === "income") {
      const label = tx.category?.name ?? "Uncategorized";
      ordinaryIncome += tx.amountMinor;
      incomeByLabel.set(label, (incomeByLabel.get(label) ?? 0n) + tx.amountMinor);
      continue;
    }
    if (tx.type === "expense") {
      const label = tx.category?.name ?? "Uncategorized";
      ordinaryExpense += tx.amountMinor;
      expenseByLabel.set(label, (expenseByLabel.get(label) ?? 0n) + tx.amountMinor);
      continue;
    }

    const direction = classifySettlementDirection(userId, tx.settlementTransfer);
    if (!direction) {
      continue;
    }
    const householdKey = tx.householdId ?? "";
    householdNames.set(householdKey, tx.household?.name ?? null);
    const bucket = direction === "received" ? receivedByHousehold : paidByHousehold;
    bucket.set(householdKey, (bucket.get(householdKey) ?? 0n) + tx.amountMinor);
  }

  let settlementsReceived = 0n;
  for (const [householdKey, amountMinor] of receivedByHousehold) {
    settlementsReceived += amountMinor;
    const label = settlementCashflowLabel("received", householdNames.get(householdKey));
    incomeByLabel.set(label, (incomeByLabel.get(label) ?? 0n) + amountMinor);
  }

  let settlementsPaid = 0n;
  for (const [householdKey, amountMinor] of paidByHousehold) {
    settlementsPaid += amountMinor;
    const label = settlementCashflowLabel("paid", householdNames.get(householdKey));
    expenseByLabel.set(label, (expenseByLabel.get(label) ?? 0n) + amountMinor);
  }

  const { incomeTotal, expenseTotal, leftover } = computePersonalCashflowTotals({
    ordinaryIncomeMinor: ordinaryIncome,
    ordinaryExpenseMinor: ordinaryExpense,
    settlementsReceivedMinor: settlementsReceived,
    settlementsPaidMinor: settlementsPaid,
  });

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
