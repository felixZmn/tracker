import { describe, expect, it } from "vitest";
import {
  computeCashflowTotals,
  utcMonthRange,
} from "@/src/server/services/cashflow-service";

describe("cashflow aggregation", () => {
  it("computes leftover as income - expense in integer minor units", () => {
    const result = computeCashflowTotals(
      [100_00n, 50_00n],
      [30_00n, 20_00n],
    );
    expect(result.incomeTotal).toBe(150_00n);
    expect(result.expenseTotal).toBe(50_00n);
    expect(result.leftover).toBe(100_00n);
  });

  it("allows negative leftover", () => {
    const result = computeCashflowTotals([10_00n], [40_00n]);
    expect(result.leftover).toBe(-30_00n);
  });

  it("uses UTC month boundaries [start, end)", () => {
    const { start, end } = utcMonthRange("2026-08");
    expect(start.toISOString()).toBe("2026-08-01T00:00:00.000Z");
    expect(end.toISOString()).toBe("2026-09-01T00:00:00.000Z");
  });

  it("handles January and December UTC edges", () => {
    const jan = utcMonthRange("2026-01");
    expect(jan.start.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(jan.end.toISOString()).toBe("2026-02-01T00:00:00.000Z");

    const dec = utcMonthRange("2026-12");
    expect(dec.start.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(dec.end.toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
});
