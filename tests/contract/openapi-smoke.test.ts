import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const CRITICAL = [
  "/me",
  "/transactions",
  "/dashboard/cashflow",
  "/households",
  "/accounts/{accountId}/default",
];

describe("openapi smoke", () => {
  it("lists critical paths", () => {
    const yaml = readFileSync(
      resolve("specs/001-expense-income-tracker/contracts/openapi.yaml"),
      "utf8",
    );
    for (const path of CRITICAL) {
      expect(yaml).toContain(path);
    }
  });
});
