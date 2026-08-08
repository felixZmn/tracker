/**
 * Monthly recurring schedule helpers (FR-016, FR-025, FR-026). All dates are UTC.
 */

/** Parse YYYY-MM into numeric year and month (1–12). */
function parseYearMonth(yearMonth: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth);
  if (!match) {
    throw new Error("yearMonth must be YYYY-MM");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new Error("yearMonth month must be 01–12");
  }
  return { year, month };
}

/**
 * Occurrence calendar date in UTC for a period key and configured day-of-month.
 * Day 31 (or any day past month end) maps to the last day of that month.
 */
export function occurrenceDateUtc(yearMonth: string, dayOfMonth: number): Date {
  if (dayOfMonth < 1 || dayOfMonth > 31) {
    throw new Error("dayOfMonth must be 1–31");
  }
  const { year, month } = parseYearMonth(yearMonth);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(dayOfMonth, lastDay);
  return new Date(Date.UTC(year, month - 1, day));
}

/** UTC calendar date as YYYY-MM-DD for comparison (ignores time-of-day). */
function utcDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * FR-025: skip generation for the activate/create month when its occurrence date
 * is strictly before today (UTC calendar date).
 */
export function shouldSkipMonthOnActivate(
  yearMonth: string,
  dayOfMonth: number,
  todayUtc: Date,
): boolean {
  const occurrence = occurrenceDateUtc(yearMonth, dayOfMonth);
  return utcDateKey(occurrence) < utcDateKey(todayUtc);
}

/**
 * FR-026: a month is due for catch-up when its occurrence date is on or before
 * today (UTC calendar date).
 */
export function isMonthDueForCatchUp(
  yearMonth: string,
  dayOfMonth: number,
  todayUtc: Date,
): boolean {
  const occurrence = occurrenceDateUtc(yearMonth, dayOfMonth);
  return utcDateKey(occurrence) <= utcDateKey(todayUtc);
}
