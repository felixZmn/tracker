import { describe, expect, it } from "vitest";
import {
  STARTER_CATEGORIES,
  STARTER_CATEGORY_NAMES,
} from "@/src/server/domain/default-categories";

const EXPECTED_NAMES = [
  "Salary",
  "Side income",
  "Investments",
  "Other income",
  "Groceries",
  "Dining out",
  "Housing",
  "Utilities",
  "Transport",
  "Health",
  "Insurance",
  "Entertainment",
  "Shopping",
  "Subscriptions",
  "Travel",
  "Education",
  "Personal care",
  "Gifts & donations",
];

describe("starter category catalog", () => {
  it("has exactly 18 entries with FR-003 names and kinds", () => {
    expect(STARTER_CATEGORIES).toHaveLength(18);
    expect(STARTER_CATEGORY_NAMES).toEqual(EXPECTED_NAMES);
    const income = STARTER_CATEGORIES.filter((c) => c.kind === "income");
    const expense = STARTER_CATEGORIES.filter((c) => c.kind === "expense");
    expect(income).toHaveLength(4);
    expect(expense).toHaveLength(14);
  });

  it("gives every starter non-empty helpText", () => {
    for (const c of STARTER_CATEGORIES) {
      expect(c.helpText.trim().length).toBeGreaterThan(0);
    }
  });

  it("covers SaaS/tools in Subscriptions and VPS/hosting in Utilities", () => {
    const subscriptions = STARTER_CATEGORIES.find((c) => c.name === "Subscriptions")!;
    const utilities = STARTER_CATEGORIES.find((c) => c.name === "Utilities")!;
    expect(subscriptions.helpText.toLowerCase()).toMatch(/software|saas|tool/);
    expect(utilities.helpText.toLowerCase()).toMatch(/utilit/);
    expect(utilities.helpText.toLowerCase()).toMatch(/vps|hosting|server/);
  });
});
