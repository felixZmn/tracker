import { describe, expect, it } from "vitest";
import { minorDigitsForCurrency } from "@/src/server/domain/money";

describe("money helpers", () => {
  it("uses 2 minor digits for EUR by default", () => {
    expect(minorDigitsForCurrency("EUR")).toBe(2);
    expect(minorDigitsForCurrency("usd")).toBe(2);
  });

  it("uses 0 minor digits for JPY", () => {
    expect(minorDigitsForCurrency("JPY")).toBe(0);
  });
});
