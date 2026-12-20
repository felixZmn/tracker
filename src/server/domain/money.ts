/**
 * Integer minor-unit money helpers. Never use IEEE-754 floats for money math.
 */
export { minorDigitsForCurrency } from "@/src/lib/currency-digits";

export function assertPositiveMinor(amountMinor: bigint): void {
  if (amountMinor <= 0n) {
    throw new Error("amountMinor must be > 0");
  }
}
