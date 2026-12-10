/**
 * Integer minor-unit money helpers. Never use IEEE-754 floats for money math.
 */
import { minorDigitsForCurrency } from "@/src/lib/currency-digits";

export { minorDigitsForCurrency };

/**
 * Parse a decimal money string (e.g. "12.34") into minor units.
 * Rejects floats as inputs; only strings/integers allowed.
 */
export function parseMinorUnits(amount: string | bigint | number, currency: string): bigint {
  if (typeof amount === "bigint") {
    if (amount < 0n) {
      throw new Error("amountMinor must be non-negative");
    }
    return amount;
  }

  if (typeof amount === "number") {
    if (!Number.isInteger(amount) || !Number.isSafeInteger(amount)) {
      throw new Error("numeric amount must be a safe integer minor-unit value");
    }
    if (amount < 0) {
      throw new Error("amountMinor must be non-negative");
    }
    return BigInt(amount);
  }

  const trimmed = amount.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error("invalid money string");
  }

  const digits = minorDigitsForCurrency(currency);
  const [wholePart, fracPart = ""] = trimmed.split(".");
  if (fracPart.length > digits) {
    throw new Error(`too many fractional digits for ${currency}`);
  }
  const paddedFrac = fracPart.padEnd(digits, "0");
  const combined = `${wholePart}${paddedFrac}`.replace(/^0+(?=\d)/, "") || "0";
  return BigInt(combined);
}

/**
 * Format minor units for display only (not for further money math).
 */
export function formatMinorUnits(amountMinor: bigint, currency: string): string {
  if (amountMinor < 0n) {
    throw new Error("amountMinor must be non-negative");
  }
  const digits = minorDigitsForCurrency(currency);
  if (digits === 0) {
    return amountMinor.toString();
  }
  const negative = false;
  const abs = amountMinor;
  const scale = 10n ** BigInt(digits);
  const whole = abs / scale;
  const frac = abs % scale;
  const fracStr = frac.toString().padStart(digits, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${fracStr}`;
}

export function assertPositiveMinor(amountMinor: bigint): void {
  if (amountMinor <= 0n) {
    throw new Error("amountMinor must be > 0");
  }
}
