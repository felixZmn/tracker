/** Parse a decimal major-unit string into minor units (e.g. "12.34" → "1234"). */
export function majorToMinorString(major: string): string {
  const trimmed = major.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error("Enter a valid amount");
  }
  const [whole, frac = ""] = trimmed.split(".");
  if (frac.length > 2) throw new Error("Too many decimal places");
  const padded = frac.padEnd(2, "0");
  const combined = `${whole}${padded}`.replace(/^0+(?=\d)/, "") || "0";
  if (combined === "0") throw new Error("Amount must be greater than zero");
  return combined;
}

export function minorToMajorString(minor: string): string {
  const normalized = minor.replace(/^0+/, "") || "0";
  if (normalized.length <= 2) {
    return `0.${normalized.padStart(2, "0")}`;
  }
  const whole = normalized.slice(0, -2);
  const frac = normalized.slice(-2);
  return `${whole}.${frac}`;
}
