/** Display-only formatting of minor-unit strings from the API (client-safe). */

const MINOR_DIGITS: Record<string, number> = {
  JPY: 0,
  KRW: 0,
  VND: 0,
  ISK: 0,
  CLP: 0,
};

function digitsFor(currency: string): number {
  return MINOR_DIGITS[currency.toUpperCase()] ?? 2;
}

export function formatMoneyDisplay(
  amountMinor: string,
  currency: string,
): string {
  try {
    const value = BigInt(amountMinor);
    const negative = value < 0n;
    const abs = negative ? -value : value;
    const digits = digitsFor(currency);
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
