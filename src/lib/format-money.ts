/** Display-only formatting of minor-unit strings from the API (client-safe). */

import { minorDigitsForCurrency } from "@/src/lib/currency-digits";

export function formatMoneyDisplay(
  amountMinor: string,
  currency: string,
): string {
  try {
    const value = BigInt(amountMinor);
    const negative = value < 0n;
    const abs = negative ? -value : value;
    const digits = minorDigitsForCurrency(currency);
    if (digits === 0) {
      return `${negative ? "-" : ""}${abs.toString()} ${currency}`;
    }
    const scale = 10n ** BigInt(digits);
    const whole = abs / scale;
    const frac = (abs % scale).toString().padStart(digits, "0");
    return `${negative ? "-" : ""}${whole.toString()}.${frac} ${currency}`;
  } catch {
    return `${amountMinor} ${currency}`;
  }
}
