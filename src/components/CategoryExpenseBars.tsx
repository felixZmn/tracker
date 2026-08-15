"use client";

import { useMemo, useState } from "react";
import { formatMoneyDisplay } from "@/src/lib/format-money";
import { barHeightRatio } from "@/src/lib/bar-scale";
import {
  categoryBarMaxMinor,
  resolveSelectedCategory,
} from "@/src/server/domain/category-trends";
import {
  BAR_PLOT_HEIGHT_CLASS,
  BarChartPlot,
} from "@/src/components/BarChartPlot";

export type CategoryTrendMonth = {
  yearMonth: string;
  expenseTotalMinor: string;
};

export type CategoryTrendSeries = {
  label: string;
  months: CategoryTrendMonth[];
};

type CategoryExpenseBarsProps = {
  currency: string;
  categories: CategoryTrendSeries[];
  defaultCategoryLabel: string | null;
};

function monthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", {
    month: "short",
    timeZone: "UTC",
  });
}

export function CategoryExpenseBars({
  currency,
  categories,
  defaultCategoryLabel,
}: CategoryExpenseBarsProps) {
  const [selectedLabel, setSelectedLabel] = useState<string | null>(defaultCategoryLabel);

  const resolvedLabel = resolveSelectedCategory(
    selectedLabel,
    categories,
    defaultCategoryLabel,
  );

  const selected = categories.find((series) => series.label === resolvedLabel) ?? null;

  const maxMinor = useMemo(() => {
    if (!selected) {
      return 0n;
    }
    return categoryBarMaxMinor(
      selected.months.map((month) => ({
        expenseTotalMinor: BigInt(month.expenseTotalMinor),
      })),
    );
  }, [selected]);

  if (categories.length === 0) {
    return <p className="text-sm text-muted">No expense categories for this period.</p>;
  }

  return (
    <div className="rounded-soft border border-line bg-surface/80 p-4 shadow-soft sm:p-5">
      <label className="mb-3 flex flex-wrap items-center gap-2 text-sm text-ink">
        <span className="text-muted">Category</span>
        <select
          className="rounded-soft border border-line bg-surface px-2 py-1 text-sm text-ink"
          value={resolvedLabel ?? ""}
          onChange={(event) => setSelectedLabel(event.target.value)}
        >
          {categories.map((series) => (
            <option key={series.label} value={series.label}>
              {series.label}
            </option>
          ))}
        </select>
      </label>

      {selected ? (
        <>
          <BarChartPlot currency={currency} maxMinor={maxMinor}>
            {selected.months.map((month) => {
              const ratio = barHeightRatio(BigInt(month.expenseTotalMinor), maxMinor);
              return (
                <div
                  key={month.yearMonth}
                  className="flex min-w-0 flex-1 flex-col items-center gap-2"
                >
                  <div
                    className={`flex ${BAR_PLOT_HEIGHT_CLASS} w-full items-end justify-center`}
                    role="img"
                    aria-label={`${monthLabel(month.yearMonth)} ${selected.label} ${formatMoneyDisplay(month.expenseTotalMinor, currency)}`}
                  >
                    <div
                      className="w-3 rounded-t-sm bg-danger/70 sm:w-4"
                      style={{ height: `${Math.round(ratio * 100)}%` }}
                      title={`${selected.label} ${formatMoneyDisplay(month.expenseTotalMinor, currency)}`}
                    />
                  </div>
                  <span className="text-[10px] text-muted sm:text-xs">
                    {monthLabel(month.yearMonth)}
                  </span>
                </div>
              );
            })}
          </BarChartPlot>
          <div className="mt-4 flex flex-wrap gap-4 border-t border-line pt-3 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-danger/70" />
              {selected.label}
            </span>
          </div>
        </>
      ) : null}
    </div>
  );
}
