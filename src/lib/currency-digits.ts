/**
 * Shared ISO 4217 minor-unit digit table (client + server).
 * Default is 2 when the currency is unknown.
 */
const MINOR_DIGITS: Record<string, number> = {
  BHD: 3,
  IQD: 3,
  JOD: 3,
  KWD: 3,
  LYD: 3,
  OMR: 3,
  TND: 3,
  CLF: 4,
  UYW: 4,
  BIF: 0,
  CLP: 0,
  DJF: 0,
  GNF: 0,
  ISK: 0,
  JPY: 0,
  KMF: 0,
  KRW: 0,
  PYG: 0,
  RWF: 0,
  UGX: 0,
  UYI: 0,
  VND: 0,
  VUV: 0,
  XAF: 0,
  XOF: 0,
  XPF: 0,
};

export function minorDigitsForCurrency(currency: string): number {
  return MINOR_DIGITS[currency.toUpperCase()] ?? 2;
}

export type MajorToMinorOptions = {
  allowZero?: boolean;
  allowNegative?: boolean;
};

/**
 * Parse a decimal major-unit string into a minor-unit digit string.
 * Currency-aware (JPY=0 digits, KWD=3, EUR=2, …).
 */
export function majorToMinorString(
  major: string,
  currency = "EUR",
  opts: MajorToMinorOptions = {},
): string {
  const digits = minorDigitsForCurrency(currency);
  const trimmed = major.trim();
  const negative = opts.allowNegative === true && trimmed.startsWith("-");
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  if (!/^\d+(\.\d+)?$/.test(unsigned)) {
    throw new Error("Enter a valid amount");
  }
  const [whole, frac = ""] = unsigned.split(".");
  if (frac.length > digits) {
    throw new Error("Too many decimal places");
  }
  const padded = frac.padEnd(digits, "0");
  const combined = `${whole}${padded}`.replace(/^0+(?=\d)/, "") || "0";
  if (combined === "0" && opts.allowZero !== true && !negative) {
    throw new Error("Amount must be greater than zero");
  }
  return negative && combined !== "0" ? `-${combined}` : combined;
}

export function minorToMajorString(minor: string, currency = "EUR"): string {
  const digits = minorDigitsForCurrency(currency);
  const normalized = minor.replace(/^0+/, "") || "0";
  if (digits === 0) {
    return normalized;
  }
  if (normalized.length <= digits) {
    return `0.${normalized.padStart(digits, "0")}`;
  }
  const whole = normalized.slice(0, -digits);
  const frac = normalized.slice(-digits);
  return `${whole}.${frac}`;
}
