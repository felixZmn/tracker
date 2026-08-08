import { describe, expect, it } from "vitest";
import {
  isMonthDueForCatchUp,
  occurrenceDateUtc,
  shouldSkipMonthOnActivate,
} from "@/src/server/domain/recurring-schedule";

describe("occurrenceDateUtc", () => {
  it("maps day 31 to the last day of February (non-leap)", () => {
    const date = occurrenceDateUtc("2025-02", 31);
    expect(date.toISOString()).toBe("2025-02-28T00:00:00.000Z");
  });

  it("maps day 31 to the last day of February (leap year)", () => {
    const date = occurrenceDateUtc("2024-02", 31);
    expect(date.toISOString()).toBe("2024-02-29T00:00:00.000Z");
  });

  it("uses the configured day when it exists in the month", () => {
    const date = occurrenceDateUtc("2026-08", 15);
    expect(date.toISOString()).toBe("2026-08-15T00:00:00.000Z");
  });
});

describe("shouldSkipMonthOnActivate (FR-025)", () => {
  it("skips when the occurrence date is strictly before today (UTC)", () => {
    const today = new Date("2026-08-08T15:30:00.000Z");
    expect(shouldSkipMonthOnActivate("2026-08", 5, today)).toBe(true);
  });

  it("does not skip when the occurrence date is today (UTC)", () => {
    const today = new Date("2026-08-08T01:00:00.000Z");
    expect(shouldSkipMonthOnActivate("2026-08", 8, today)).toBe(false);
  });

  it("does not skip when the occurrence date is after today (UTC)", () => {
    const today = new Date("2026-08-08T23:59:59.000Z");
    expect(shouldSkipMonthOnActivate("2026-08", 20, today)).toBe(false);
  });
});

describe("isMonthDueForCatchUp (FR-026)", () => {
  it("is due when the occurrence date is on or before today (UTC)", () => {
    const today = new Date("2026-08-08T12:00:00.000Z");
    expect(isMonthDueForCatchUp("2026-08", 8, today)).toBe(true);
    expect(isMonthDueForCatchUp("2026-08", 5, today)).toBe(true);
  });

  it("is not due when the occurrence date is after today (UTC)", () => {
    const today = new Date("2026-08-08T00:00:00.000Z");
    expect(isMonthDueForCatchUp("2026-08", 9, today)).toBe(false);
  });
});
