/**
 * Settlement netting and pairwise obligation algorithm (research.md §10).
 * All amounts are integer minor units.
 */

import { allocateByShareBps, type ShareInput } from "./split";

export type SettlementTxInput = {
  /** Transaction type determines whether the ledger owner paid or received money. */
  type: "income" | "expense";
  payerUserId: string;
  amountMinor: bigint;
  /** Effective split for this transaction (override or historized default). */
  shares: ShareInput[];
};

export type MemberNet = {
  userId: string;
  /** paid - owed; positive = creditor, negative = debtor */
  netMinor: bigint;
};

export type PairwiseObligation = {
  fromUserId: string;
  toUserId: string;
  amountMinor: bigint;
};

/**
 * Compute paid/owed nets for a set of household transactions in a month.
 * `net[member] = paid[member] - owed[member]`.
 */
export function computeMemberNets(transactions: SettlementTxInput[]): MemberNet[] {
  const paid = new Map<string, bigint>();
  const owed = new Map<string, bigint>();

  const touch = (map: Map<string, bigint>, userId: string, delta: bigint) => {
    map.set(userId, (map.get(userId) ?? 0n) + delta);
  };

  for (const tx of transactions) {
    if (tx.amountMinor <= 0n) {
      throw new Error("transaction amountMinor must be > 0");
    }
    const sign = tx.type === "income" ? -1n : 1n;
    touch(paid, tx.payerUserId, sign * tx.amountMinor);
    const allocated = allocateByShareBps(tx.amountMinor, tx.shares);
    for (const a of allocated) {
      touch(owed, a.userId, sign * a.amountMinor);
    }
  }

  const userIds = new Set<string>([...paid.keys(), ...owed.keys()]);
  const nets: MemberNet[] = [...userIds]
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .map((userId) => ({
      userId,
      netMinor: (paid.get(userId) ?? 0n) - (owed.get(userId) ?? 0n),
    }));

  const sum = nets.reduce((acc, n) => acc + n.netMinor, 0n);
  if (sum !== 0n) {
    throw new Error(`member nets must sum to 0, got ${sum.toString()}`);
  }

  return nets;
}

/**
 * Greedy pairwise settle: repeatedly match largest creditor with largest debtor.
 */
export function netsToPairwiseObligations(nets: MemberNet[]): PairwiseObligation[] {
  const sum = nets.reduce((acc, n) => acc + n.netMinor, 0n);
  if (sum !== 0n) {
    throw new Error(`member nets must sum to 0, got ${sum.toString()}`);
  }

  type Mutable = { userId: string; netMinor: bigint };
  const working: Mutable[] = nets
    .filter((n) => n.netMinor !== 0n)
    .map((n) => ({ userId: n.userId, netMinor: n.netMinor }));

  const obligations: PairwiseObligation[] = [];

  while (working.length > 0) {
    working.sort((a, b) => {
      if (a.netMinor === b.netMinor) {
        return a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0;
      }
      return a.netMinor < b.netMinor ? -1 : 1;
    });

    const debtor = working[0]!;
    const creditor = working[working.length - 1]!;

    if (debtor.netMinor >= 0n || creditor.netMinor <= 0n) {
      break;
    }

    const debt = -debtor.netMinor;
    const credit = creditor.netMinor;
    const transfer = debt < credit ? debt : credit;

    obligations.push({
      fromUserId: debtor.userId,
      toUserId: creditor.userId,
      amountMinor: transfer,
    });

    debtor.netMinor += transfer;
    creditor.netMinor -= transfer;

    const next = working.filter((w) => w.netMinor !== 0n);
    working.length = 0;
    working.push(...next);
  }

  if (working.some((w) => w.netMinor !== 0n)) {
    throw new Error("failed to fully settle nets into pairwise obligations");
  }

  return obligations;
}

/**
 * End-to-end: transactions → pairwise obligations.
 */
export function computeSettlementObligations(
  transactions: SettlementTxInput[],
): PairwiseObligation[] {
  const nets = computeMemberNets(transactions);
  return netsToPairwiseObligations(nets);
}
