/**
 * Personal cashflow aggregation helpers. Amounts are integer minor units.
 */

export type SettlementDirection = "received" | "paid";

export type SettlementTransferRef = {
  fromUserId: string;
  toUserId: string;
};

/**
 * Same direction rule as account balances (002 FR-021):
 * toUserId = received (income), fromUserId = paid (expense).
 */
export function classifySettlementDirection(
  userId: string,
  transfer: SettlementTransferRef | null | undefined,
): SettlementDirection | null {
  if (!transfer) {
    return null;
  }
  if (transfer.toUserId === userId) {
    return "received";
  }
  if (transfer.fromUserId === userId) {
    return "paid";
  }
  return null;
}

export function settlementCashflowLabel(
  direction: SettlementDirection,
  householdName: string | null | undefined,
): string {
  const base = direction === "received" ? "Settlements received" : "Settlements paid";
  const name = householdName?.trim();
  return name ? `${base} — ${name}` : base;
}

export function computePersonalCashflowTotals(input: {
  ordinaryIncomeMinor: bigint;
  ordinaryExpenseMinor: bigint;
  settlementsReceivedMinor: bigint;
  settlementsPaidMinor: bigint;
}): { incomeTotal: bigint; expenseTotal: bigint; leftover: bigint } {
  const incomeTotal = input.ordinaryIncomeMinor + input.settlementsReceivedMinor;
  const expenseTotal = input.ordinaryExpenseMinor + input.settlementsPaidMinor;
  return {
    incomeTotal,
    expenseTotal,
    leftover: incomeTotal - expenseTotal,
  };
}
