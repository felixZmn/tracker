import { describe, expect, it } from "vitest";
import {
  formatMinorUnits,
  minorDigitsForCurrency,
  parseMinorUnits,
} from "@/src/server/domain/money";

describe("money helpers", () => {
  it("uses 2 minor digits for EUR by default", () => {
    expect(minorDigitsForCurrency("EUR")).toBe(2);
    expect(minorDigitsForCurrency("usd")).toBe(2);
  });

  it("uses 0 minor digits for JPY", () => {
    expect(minorDigitsForCurrency("JPY")).toBe(0);
  });

  it("parses decimal strings into exact minor units", () => {
    expect(parseMinorUnits("12.34", "EUR")).toBe(1234n);
    expect(parseMinorUnits("0.01", "USD")).toBe(1n);
    expect(parseMinorUnits("100", "EUR")).toBe(10000n);
    expect(parseMinorUnits("100", "JPY")).toBe(100n);
  });

  it("accepts bigint and safe integer minor units", () => {
    expect(parseMinorUnits(1234n, "EUR")).toBe(1234n);
    expect(parseMinorUnits(50, "EUR")).toBe(50n);
  });

  it("rejects float numbers and invalid strings", () => {
    expect(() => parseMinorUnits(12.34, "EUR")).toThrow(/safe integer/);
    expect(() => parseMinorUnits("12.345", "EUR")).toThrow(/fractional/);
    expect(() => parseMinorUnits("-1", "EUR")).toThrow(/invalid/);
    expect(() => parseMinorUnits("abc", "EUR")).toThrow(/invalid/);
  });

  it("formats minor units for display without float math", () => {
    expect(formatMinorUnits(1234n, "EUR")).toBe("12.34");
    expect(formatMinorUnits(1n, "USD")).toBe("0.01");
    expect(formatMinorUnits(100n, "JPY")).toBe("100");
    expect(formatMinorUnits(0n, "EUR")).toBe("0.00");
  });
});
