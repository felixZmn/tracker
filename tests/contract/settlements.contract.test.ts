import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("settlements contract", () => {
  it("openapi documents settle endpoint", () => {
    const yaml = readFileSync(
      resolve("specs/001-expense-income-tracker/contracts/openapi.yaml"),
      "utf8",
    );
    expect(yaml).toContain("/households/{householdId}/settlements");
    expect(yaml).toContain("settleHouseholdMonth");
  });
});
