import { describe, expect, it } from "vitest";
import { barHeightRatio } from "@/src/lib/bar-scale";
import {
  aggregateCategoryExpenseTrends,
  categoryBarMaxMinor,
  pickDefaultCategoryLabel,
  resolveSelectedCategory,
} from "@/src/server/domain/category-trends";

const WINDOW = ["2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08"];

describe("aggregateCategoryExpenseTrends", () => {
  it("groups by category name and Uncategorized, zero-fills months, omits zero-sum labels", () => {
    const result = aggregateCategoryExpenseTrends(
      [
        { yearMonth: "2026-07", categoryLabel: "Groceries", amountMinor: 40n },
        { yearMonth: "2026-08", categoryLabel: "Groceries", amountMinor: 40n },
        { yearMonth: "2026-08", categoryLabel: null, amountMinor: 10n },
        { yearMonth: "2026-08", categoryLabel: "  ", amountMinor: 5n },
      ],
      WINDOW,
      "2026-08",
    );

    expect(result.categories.map((c) => c.label)).toEqual(["Groceries", "Uncategorized"]);
    const groceries = result.categories.find((c) => c.label === "Groceries")!;
    expect(groceries.months).toHaveLength(6);
    expect(groceries.months.map((m) => m.yearMonth)).toEqual(WINDOW);
    expect(groceries.months.find((m) => m.yearMonth === "2026-03")!.expenseTotalMinor).toBe(0n);
    expect(groceries.months.find((m) => m.yearMonth === "2026-07")!.expenseTotalMinor).toBe(40n);
    expect(groceries.months.find((m) => m.yearMonth === "2026-08")!.expenseTotalMinor).toBe(40n);

    const uncategorized = result.categories.find((c) => c.label === "Uncategorized")!;
    expect(uncategorized.months.find((m) => m.yearMonth === "2026-08")!.expenseTotalMinor).toBe(
      15n,
    );
  });

  it("returns empty categories and null default when there are no rows", () => {
    const result = aggregateCategoryExpenseTrends([], WINDOW, "2026-08");
    expect(result.categories).toEqual([]);
    expect(result.defaultCategoryLabel).toBeNull();
  });

  it("sums two Groceries rows in the same month exactly", () => {
    const result = aggregateCategoryExpenseTrends(
      [
        { yearMonth: "2026-08", categoryLabel: "Groceries", amountMinor: 30n },
        { yearMonth: "2026-08", categoryLabel: "Groceries", amountMinor: 50n },
      ],
      WINDOW,
      "2026-08",
    );
    const groceries = result.categories.find((c) => c.label === "Groceries")!;
    expect(groceries.months.find((m) => m.yearMonth === "2026-08")!.expenseTotalMinor).toBe(80n);
  });

  it("defaults to the largest total in endMonth, else largest in the window, ties by name", () => {
    const endMonthLargest = aggregateCategoryExpenseTrends(
      [
        { yearMonth: "2026-08", categoryLabel: "Rent", amountMinor: 50n },
        { yearMonth: "2026-08", categoryLabel: "Groceries", amountMinor: 80n },
      ],
      WINDOW,
      "2026-08",
    );
    expect(endMonthLargest.defaultCategoryLabel).toBe("Groceries");

    const windowFallback = aggregateCategoryExpenseTrends(
      [
        { yearMonth: "2026-07", categoryLabel: "Rent", amountMinor: 200n },
        { yearMonth: "2026-07", categoryLabel: "Groceries", amountMinor: 10n },
      ],
      WINDOW,
      "2026-08",
    );
    expect(windowFallback.defaultCategoryLabel).toBe("Rent");

    const tied = aggregateCategoryExpenseTrends(
      [
        { yearMonth: "2026-08", categoryLabel: "Zoo", amountMinor: 40n },
        { yearMonth: "2026-08", categoryLabel: "Apple", amountMinor: 40n },
      ],
      WINDOW,
      "2026-08",
    );
    expect(tied.defaultCategoryLabel).toBe("Apple");
  });
});

describe("category bar height ratio", () => {
  it("uses the selected series peak so 80 then 40 is 1 and 0.5 even if income is larger", () => {
    const months = [
      { yearMonth: "2026-07", expenseTotalMinor: 80n },
      { yearMonth: "2026-08", expenseTotalMinor: 40n },
    ];
    const max = categoryBarMaxMinor(months);
    expect(max).toBe(80n);
    expect(barHeightRatio(80n, max)).toBe(1);
    expect(barHeightRatio(40n, max)).toBe(0.5);
    expect(barHeightRatio(0n, max)).toBe(0);
    expect(typeof max).toBe("bigint");
  });
});

describe("pickDefaultCategoryLabel", () => {
  it("returns null for an empty list", () => {
    expect(pickDefaultCategoryLabel([], "2026-08")).toBeNull();
  });
});

describe("resolveSelectedCategory", () => {
  const categories = [{ label: "Groceries" }, { label: "Rent" }];

  it("keeps the previous label when it is still present", () => {
    expect(resolveSelectedCategory("Rent", categories, "Groceries")).toBe("Rent");
  });

  it("uses the default when the previous label is gone", () => {
    expect(resolveSelectedCategory("Travel", categories, "Groceries")).toBe("Groceries");
  });

  it("returns null when previous and default are both missing", () => {
    expect(resolveSelectedCategory("Travel", [], null)).toBeNull();
  });
});
