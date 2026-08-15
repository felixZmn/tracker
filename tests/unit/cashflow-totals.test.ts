import { describe, expect, it } from "vitest";
import { computePersonalCashflowTotals } from "@/src/server/domain/cashflow";

describe("computePersonalCashflowTotals", () => {
  it("adds 50 received on top of 100 ordinary expense (leftover -50)", () => {
    const result = computePersonalCashflowTotals({
      ordinaryIncomeMinor: 0n,
      ordinaryExpenseMinor: 100n,
      settlementsReceivedMinor: 50n,
      settlementsPaidMinor: 0n,
    });
    expect(result.incomeTotal).toBe(50n);
    expect(result.expenseTotal).toBe(100n);
    expect(result.leftover).toBe(-50n);
  });

  it("computes leftover when income + received exceed expense + paid", () => {
    const result = computePersonalCashflowTotals({
      ordinaryIncomeMinor: 80n,
      ordinaryExpenseMinor: 10n,
      settlementsReceivedMinor: 20n,
      settlementsPaidMinor: 5n,
    });
    expect(result.incomeTotal).toBe(100n);
    expect(result.expenseTotal).toBe(15n);
    expect(result.leftover).toBe(85n);
  });

  it("computes shortfall when expense + paid exceed income + received", () => {
    const result = computePersonalCashflowTotals({
      ordinaryIncomeMinor: 10n,
      ordinaryExpenseMinor: 40n,
      settlementsReceivedMinor: 5n,
      settlementsPaidMinor: 20n,
    });
    expect(result.leftover).toBe(-45n);
  });

  it("is break-even at zero leftover", () => {
    const result = computePersonalCashflowTotals({
      ordinaryIncomeMinor: 30n,
      ordinaryExpenseMinor: 10n,
      settlementsReceivedMinor: 20n,
      settlementsPaidMinor: 40n,
    });
    expect(result.incomeTotal).toBe(50n);
    expect(result.expenseTotal).toBe(50n);
    expect(result.leftover).toBe(0n);
  });

  it("uses exact bigint only", () => {
    const result = computePersonalCashflowTotals({
      ordinaryIncomeMinor: 1n,
      ordinaryExpenseMinor: 0n,
      settlementsReceivedMinor: 1n,
      settlementsPaidMinor: 0n,
    });
    expect(typeof result.leftover).toBe("bigint");
    expect(result.leftover).toBe(2n);
  });
});
