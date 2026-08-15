/**
 * Display-only bar chart scale. Tick amounts stay integer minor units;
 * CSS height may use a 0–1 Number ratio.
 */

/** Smallest 1 / 2 / 5 × 10^n that is >= n. */
export function ceilToNiceMinor(n: bigint): bigint {
  if (n <= 1n) {
    return 1n;
  }
  let exp = 1n;
  while (exp * 10n <= n) {
    exp *= 10n;
  }
  for (const mantissa of [1n, 2n, 5n, 10n]) {
    const candidate = mantissa * exp;
    if (candidate >= n) {
      return candidate;
    }
  }
  return 10n * exp;
}

/**
 * Money guide ticks for a bar plot whose tallest bar is `maxMinor`.
 * Only intermediate round amounts — not 0 and not the peak.
 */
export function barScaleTicks(maxMinor: bigint, divisions = 3): bigint[] {
  if (maxMinor <= 0n) {
    return [];
  }
  const rawStep = maxMinor / BigInt(divisions);
  const step = ceilToNiceMinor(rawStep > 0n ? rawStep : 1n);
  const minGap = maxMinor / 10n;
  const ticks: bigint[] = [];
  for (let tick = step; tick < maxMinor; tick += step) {
    const farFromZero = minGap === 0n || tick >= minGap;
    const farFromMax = minGap === 0n || maxMinor - tick >= minGap;
    if (farFromZero && farFromMax) {
      ticks.push(tick);
    }
  }
  return ticks;
}

export function barHeightRatio(value: bigint, max: bigint): number {
  if (value <= 0n || max <= 0n) {
    return 0;
  }
  const valueNumber = Number(value);
  const maxNumber = Number(max);
  if (!Number.isFinite(valueNumber) || !Number.isFinite(maxNumber) || maxNumber <= 0) {
    return 0;
  }
  return Math.min(1, valueNumber / maxNumber);
}

export function maxMinorFromStrings(values: string[]): bigint {
  let max = 0n;
  for (const value of values) {
    try {
      const n = BigInt(value);
      if (n > max) {
        max = n;
      }
    } catch {
      // ignore non-integer display strings
    }
  }
  return max;
}
