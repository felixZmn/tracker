/**
 * Split allocation using basis points (10000 = 100%).
 * Remainder rule (research.md): truncating division toward zero per member in
 * ascending userId order, then assign leftover +1 minor units in the same order.
 */

export const SHARE_BPS_TOTAL = 10_000;

export type ShareInput = {
  userId: string;
  shareBps: number;
};

export type AllocatedShare = {
  userId: string;
  amountMinor: bigint;
};

export function assertSharesSumToTotal(shares: ShareInput[]): void {
  const sum = shares.reduce((acc, s) => acc + s.shareBps, 0);
  if (sum !== SHARE_BPS_TOTAL) {
    throw new Error(`shareBps must sum to ${SHARE_BPS_TOTAL}, got ${sum}`);
  }
  for (const s of shares) {
    if (!Number.isInteger(s.shareBps) || s.shareBps < 0) {
      throw new Error("shareBps must be a non-negative integer");
    }
  }
}

/**
 * Allocate `amountMinor` across members by shareBps with exact integer remainder.
 */
export function allocateByShareBps(amountMinor: bigint, shares: ShareInput[]): AllocatedShare[] {
  if (amountMinor < 0n) {
    throw new Error("amountMinor must be non-negative");
  }
  if (shares.length === 0) {
    throw new Error("shares must not be empty");
  }
  assertSharesSumToTotal(shares);

  const ordered = [...shares].sort((a, b) => (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0));

  const allocated: AllocatedShare[] = ordered.map((s) => ({
    userId: s.userId,
    // truncating division toward zero (non-negative amounts)
    amountMinor: (amountMinor * BigInt(s.shareBps)) / BigInt(SHARE_BPS_TOTAL),
  }));

  const allocatedSum = allocated.reduce((acc, a) => acc + a.amountMinor, 0n);
  let remainder = amountMinor - allocatedSum;

  let i = 0;
  while (remainder > 0n) {
    allocated[i % allocated.length]!.amountMinor += 1n;
    remainder -= 1n;
    i += 1;
  }

  return allocated;
}

function byAscendingUserId<T extends { userId: string }>(shares: T[]): T[] {
  return [...shares].sort((a, b) =>
    a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0,
  );
}

function equalShareBps(userIds: string[]): ShareInput[] {
  const n = userIds.length;
  if (n === 0) {
    throw new Error("shares must not be empty");
  }
  const ordered = [...userIds].sort();
  const base = Math.floor(SHARE_BPS_TOTAL / n);
  const shares = ordered.map((userId) => ({ userId, shareBps: base }));
  let rem = SHARE_BPS_TOTAL - base * n;
  let i = 0;
  while (rem > 0) {
    shares[i % shares.length]!.shareBps += 1;
    rem -= 1;
    i += 1;
  }
  return shares;
}

/**
 * Scale remaining members' prior shares to total SHARE_BPS_TOTAL (FR-012).
 * Integer floor(old_i * 10000 / R), leftover +1 by ascending userId.
 * When R=0 (departing member held 100%), assign equal shares among remaining.
 */
export function scaleRemainingShares(remaining: ShareInput[]): ShareInput[] {
  if (remaining.length === 0) {
    throw new Error("shares must not be empty");
  }
  const R = remaining.reduce((acc, s) => acc + s.shareBps, 0);
  if (R === 0) {
    return equalShareBps(remaining.map((s) => s.userId));
  }
  const ordered = byAscendingUserId(remaining);
  const scaled = ordered.map((s) => ({
    userId: s.userId,
    shareBps: Math.floor((s.shareBps * SHARE_BPS_TOTAL) / R),
  }));
  let leftover = SHARE_BPS_TOTAL - scaled.reduce((acc, s) => acc + s.shareBps, 0);
  let i = 0;
  while (leftover > 0) {
    scaled[i % scaled.length]!.shareBps += 1;
    leftover -= 1;
    i += 1;
  }
  return scaled;
}
