import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const CRITICAL_001 = [
  "/me",
  "/transactions",
  "/dashboard/cashflow",
  "/households",
  "/accounts/{accountId}/default",
];

const CRITICAL_002 = [
  "/dashboard/balances",
  "/dashboard/trends",
  "/transfers",
  "/households/{householdId}/dashboard/who-owes-whom",
  "/invites/token/{token}",
  "/recurring",
];

describe("openapi smoke", () => {
  it("lists critical 001 paths", () => {
    const yaml = readFileSync(
      resolve("specs/001-expense-income-tracker/contracts/openapi.yaml"),
      "utf8",
    );
    for (const path of CRITICAL_001) {
      expect(yaml).toContain(path);
    }
  });

  it("lists critical 002 paths", () => {
    const yaml = readFileSync(
      resolve("specs/002-dashboard-household-recurring/contracts/openapi.yaml"),
      "utf8",
    );
    for (const path of CRITICAL_002) {
      expect(yaml).toContain(path);
    }
  });
});
