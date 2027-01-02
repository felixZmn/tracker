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
  "Tech",
  "Travel",
  "Education",
  "Personal care",
  "Gifts & donations",
  "Hobbies",
  "Other",
];

describe("starter category catalog", () => {
  it("has exactly 20 entries with FR-003 names and kinds", () => {
    expect(STARTER_CATEGORIES).toHaveLength(20);
    expect(STARTER_CATEGORY_NAMES).toEqual(EXPECTED_NAMES);
    const income = STARTER_CATEGORIES.filter((c) => c.kind === "income");
    const expense = STARTER_CATEGORIES.filter((c) => c.kind === "expense");
    expect(income).toHaveLength(4);
    expect(expense).toHaveLength(16);
  });

  it("gives every starter non-empty helpText", () => {
    for (const c of STARTER_CATEGORIES) {
      expect(c.helpText.trim().length).toBeGreaterThan(0);
    }
  });

  it("covers hardware, software, and hosting in Tech", () => {
    const tech = STARTER_CATEGORIES.find((c) => c.name === "Tech")!;
    expect(tech.helpText.toLowerCase()).toMatch(/hardware/);
    expect(tech.helpText.toLowerCase()).toMatch(/software|apps/);
    expect(tech.helpText.toLowerCase()).toMatch(/hosting/);
  });
});
