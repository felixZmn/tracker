/**
 * Category expense trend aggregation. Amounts are integer minor units.
 */

export const UNCATEGORIZED_LABEL = "Uncategorized";

export type CategoryExpenseRow = {
  yearMonth: string;
  categoryLabel: string | null | undefined;
  amountMinor: bigint;
};

export type CategoryTrendMonth = {
  yearMonth: string;
  expenseTotalMinor: bigint;
};

export type CategoryTrendSeries = {
  label: string;
  months: CategoryTrendMonth[];
};

export type CategoryTrendAggregate = {
  categories: CategoryTrendSeries[];
  defaultCategoryLabel: string | null;
};

export function categoryLabel(name: string | null | undefined): string {
  const trimmed = name?.trim();
  return trimmed ? trimmed : UNCATEGORIZED_LABEL;
}

export function pickDefaultCategoryLabel(
  categories: CategoryTrendSeries[],
  endMonth: string,
): string | null {
  if (categories.length === 0) {
    return null;
  }

  const withEndMonth = categories
    .map((series) => ({
      label: series.label,
      total:
        series.months.find((month) => month.yearMonth === endMonth)?.expenseTotalMinor ?? 0n,
    }))
    .filter((entry) => entry.total > 0n);

  const pool =
    withEndMonth.length > 0
      ? withEndMonth
      : categories
          .map((series) => ({
            label: series.label,
            total: series.months.reduce((sum, month) => sum + month.expenseTotalMinor, 0n),
          }))
          .filter((entry) => entry.total > 0n);

  if (pool.length === 0) {
    return null;
  }

  pool.sort((a, b) => {
    if (a.total !== b.total) {
      return a.total > b.total ? -1 : 1;
    }
    return a.label.localeCompare(b.label);
  });
  return pool[0]!.label;
}

export function aggregateCategoryExpenseTrends(
  rows: CategoryExpenseRow[],
  window: string[],
  endMonth: string,
): CategoryTrendAggregate {
  const byLabel = new Map<string, Map<string, bigint>>();
  for (const row of rows) {
    const label = categoryLabel(row.categoryLabel);
    let monthMap = byLabel.get(label);
    if (!monthMap) {
      monthMap = new Map();
      byLabel.set(label, monthMap);
    }
    monthMap.set(row.yearMonth, (monthMap.get(row.yearMonth) ?? 0n) + row.amountMinor);
  }

  const categories: CategoryTrendSeries[] = [];
  for (const [label, monthMap] of byLabel) {
    const months = window.map((yearMonth) => ({
      yearMonth,
      expenseTotalMinor: monthMap.get(yearMonth) ?? 0n,
    }));
    const windowSum = months.reduce((sum, month) => sum + month.expenseTotalMinor, 0n);
    if (windowSum === 0n) {
      continue;
    }
    categories.push({ label, months });
  }
  categories.sort((a, b) => a.label.localeCompare(b.label));

  return {
    categories,
    defaultCategoryLabel: pickDefaultCategoryLabel(categories, endMonth),
  };
}

export function categoryBarMaxMinor(months: { expenseTotalMinor: bigint }[]): bigint {
  let max = 0n;
  for (const month of months) {
    if (month.expenseTotalMinor > max) {
      max = month.expenseTotalMinor;
    }
  }
  return max;
}

/** Display-only 0–1 CSS ratio. Money values stay bigint. */
export function categoryBarHeightRatio(value: bigint, max: bigint): number {
  if (value <= 0n || max <= 0n) {
    return 0;
  }
  const valueNumber = Number(value);
  const maxNumber = Number(max);
  if (!Number.isFinite(valueNumber) || !Number.isFinite(maxNumber) || maxNumber <= 0) {
    return 0;
  }
  return Math.min(1, valueNumber / maxNumber);
}

export function resolveSelectedCategory(
  previousLabel: string | null | undefined,
  categories: { label: string }[],
  defaultCategoryLabel: string | null,
): string | null {
  if (previousLabel && categories.some((category) => category.label === previousLabel)) {
    return previousLabel;
  }
  return defaultCategoryLabel;
}
