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

const CRITICAL_008 = [
  "/households/{householdId}/members",
  "/households/{householdId}/members/{userId}",
  "MemberExitRequest",
  "HouseholdRoster",
  "shareBps",
  "label",
];

const CRITICAL_009 = [
  "/dashboard/cashflow",
  "/dashboard/trends",
  "Settlements received",
  "Settlements paid",
  "income/expense only",
];

const CRITICAL_010 = [
  "/dashboard/category-trends",
  "/households/{householdId}/dashboard/category-trends",
  "defaultCategoryLabel",
  "Uncategorized",
];

const CRITICAL_018 = [
  "/households/{householdId}/dashboard/transactions",
  "yearMonth",
  "amountMinor",
  "owner",
];

const CRITICAL_019 = [
  "/households/{householdId}/dashboard/spend-by-member",
  "yearMonth",
  "totalMinor",
  "amountMinor",
  "label",
];

const CRITICAL_020 = ["fromRecurring", "transferToAccountId"];

const CRITICAL_007 = [
  "/transactions",
  "/recurring",
  "/households/{householdId}/members/{userId}/accounts",
  "/households/{householdId}/members/{userId}/categories",
  "ownerUserId",
  "createdViaProxy",
  "createdByUserId",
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

  it("lists critical 008 roster and split-share fields", () => {
    const yaml = readFileSync(
      resolve("specs/008-household-members-splits/contracts/openapi.yaml"),
      "utf8",
    );
    for (const path of CRITICAL_008) {
      expect(yaml).toContain(path);
    }
  });

  it("lists critical 009 personal settlement cashflow semantics", () => {
    const yaml = readFileSync(
      resolve("specs/009-sankey-settlements/contracts/openapi.yaml"),
      "utf8",
    );
    for (const path of CRITICAL_009) {
      expect(yaml).toContain(path);
    }
  });

  it("lists critical 010 category-trends paths and fields", () => {
    const yaml = readFileSync(
      resolve("specs/010-category-expense-trends/contracts/openapi.yaml"),
      "utf8",
    );
    for (const path of CRITICAL_010) {
      expect(yaml).toContain(path);
    }
  });

  it("lists critical 018 household transaction list fields", () => {
    const yaml = readFileSync(
      resolve("specs/018-household-expense-list/contracts/openapi.yaml"),
      "utf8",
    );
    for (const path of CRITICAL_018) {
      expect(yaml).toContain(path);
    }
  });

  it("lists critical 019 spend-by-member fields", () => {
    const yaml = readFileSync(
      resolve("specs/019-member-spend-card/contracts/openapi.yaml"),
      "utf8",
    );
    for (const path of CRITICAL_019) {
      expect(yaml).toContain(path);
    }
  });

  it("lists critical 020 posted-recurring edit fields", () => {
    const yaml = readFileSync(
      resolve("specs/020-edit-recurring-transactions/contracts/openapi.yaml"),
      "utf8",
    );
    for (const path of CRITICAL_020) {
      expect(yaml).toContain(path);
    }
  });

  it("lists critical 007 paths and attribution fields", () => {
    const yaml = readFileSync(
      resolve("specs/007-household-proxy-expenses/contracts/openapi.yaml"),
      "utf8",
    );
    for (const path of CRITICAL_007) {
      expect(yaml).toContain(path);
    }
  });

  it("does not document removed recurring run-due endpoint", () => {
    const yaml = readFileSync(
      resolve("specs/002-dashboard-household-recurring/contracts/openapi.yaml"),
      "utf8",
    );
    expect(yaml).not.toContain("/recurring/run-due");
  });

  it("documents recurring transfer kind and transferToAccountId (016)", () => {
    const yaml = readFileSync(
      resolve("specs/002-dashboard-household-recurring/contracts/openapi.yaml"),
      "utf8",
    );
    expect(yaml).toContain("transfer");
    expect(yaml).toContain("transferToAccountId");
    expect(yaml).toContain("nullable: true");
  });
});
