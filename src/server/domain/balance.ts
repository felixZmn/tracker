/**
 * Account balance derivation (FR-021). All amounts are integer minor units.
 */

export type BalanceMovementKind =
  | "income"
  | "expense"
  | "transfer_in"
  | "transfer_out"
  | "settlement_in"
  | "settlement_out";

export type BalanceMovement = {
  kind: BalanceMovementKind;
  amountMinor: bigint;
  voided?: boolean;
};

export type TransactionLike = {
  type: "income" | "expense" | "settlement" | "transfer";
  userId: string;
  accountId: string;
  transferToAccountId?: string | null;
  amountMinor: bigint;
  voidedAt?: Date | string | null;
  settlementTransfer?: {
    fromUserId: string;
    toUserId: string;
  } | null;
};

const INFLOWS: ReadonlySet<BalanceMovementKind> = new Set([
  "income",
  "settlement_in",
  "transfer_in",
]);

/**
 * Current balance = opening + inflows − outflows (voided movements excluded).
 */
export function computeAccountBalance(
  openingBalanceMinor: bigint,
  movements: BalanceMovement[],
): bigint {
  let balance = openingBalanceMinor;
  for (const movement of movements) {
    if (movement.voided) {
      continue;
    }
    if (movement.amountMinor <= 0n) {
      throw new Error("movement amountMinor must be > 0");
    }
    if (INFLOWS.has(movement.kind)) {
      balance += movement.amountMinor;
    } else {
      balance -= movement.amountMinor;
    }
  }
  return balance;
}

/**
 * Classify a ledger row into a balance movement for a specific account, or null
 * when the transaction does not affect that account.
 */
export function classifyTransactionForAccount(
  tx: TransactionLike,
  accountId: string,
): BalanceMovement | null {
  const voided = tx.voidedAt != null;

  switch (tx.type) {
    case "income":
      if (tx.accountId !== accountId) {
        return null;
      }
      return { kind: "income", amountMinor: tx.amountMinor, voided };

    case "expense":
      if (tx.accountId !== accountId) {
        return null;
      }
      return { kind: "expense", amountMinor: tx.amountMinor, voided };

    case "transfer": {
      if (tx.accountId === accountId) {
        return { kind: "transfer_out", amountMinor: tx.amountMinor, voided };
      }
      if (tx.transferToAccountId === accountId) {
        return { kind: "transfer_in", amountMinor: tx.amountMinor, voided };
      }
      return null;
    }

    case "settlement": {
      if (tx.accountId !== accountId) {
        return null;
      }
      const transfer = tx.settlementTransfer;
      if (!transfer) {
        return null;
      }
      if (transfer.fromUserId === tx.userId) {
        return { kind: "settlement_out", amountMinor: tx.amountMinor, voided };
      }
      if (transfer.toUserId === tx.userId) {
        return { kind: "settlement_in", amountMinor: tx.amountMinor, voided };
      }
      return null;
    }

    default:
      return null;
  }
}

/**
 * Signed net contribution of a transaction to an account balance.
 * Positive = inflow, negative = outflow, zero when voided or not applicable.
 */
export function transactionSignedContributionForAccount(
  tx: TransactionLike,
  accountId: string,
): bigint {
  const movement = classifyTransactionForAccount(tx, accountId);
  if (!movement || movement.voided) {
    return 0n;
  }
  return INFLOWS.has(movement.kind) ? movement.amountMinor : -movement.amountMinor;
}
