"use client";

import { useEffect, useState } from "react";
import { IncomeExpenseBars } from "@/src/components/IncomeExpenseBars";
import { CategoryExpenseBars } from "@/src/components/CategoryExpenseBars";
import { apiFetch } from "@/src/lib/api-client";

type DashboardTrendChartsProps = {
  yearMonth: string;
};

type TrendsResponse = {
  currency: string;
  months: {
    yearMonth: string;
    incomeTotalMinor: string;
    expenseTotalMinor: string;
  }[];
};

type CategoryTrendsResponse = {
  currency: string;
  months: string[];
  defaultCategoryLabel: string | null;
  categories: {
    label: string;
    months: { yearMonth: string; expenseTotalMinor: string }[];
  }[];
};

export function DashboardTrendCharts({ yearMonth }: DashboardTrendChartsProps) {
  const [trends, setTrends] = useState<TrendsResponse | null>(null);
  const [categoryTrends, setCategoryTrends] = useState<CategoryTrendsResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      setLoadError(null);
      try {
        const [trendRes, categoryRes] = await Promise.all([
          apiFetch<TrendsResponse>(
            `/api/v1/dashboard/trends?endMonth=${encodeURIComponent(yearMonth)}&months=6`,
          ),
          apiFetch<CategoryTrendsResponse>(
            `/api/v1/dashboard/category-trends?endMonth=${encodeURIComponent(yearMonth)}&months=6`,
          ),
        ]);
        setTrends(trendRes);
        setCategoryTrends(categoryRes);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Could not load trend charts");
      }
    })();
  }, [yearMonth]);

  return (
    <>
      <section className="mb-10">
        <h2 className="mb-3 font-[family-name:var(--font-display)] text-lg text-ink">
          Income vs expenses
        </h2>
        {loadError && !trends ? (
          <p className="text-sm text-muted">{loadError}</p>
        ) : trends ? (
          <IncomeExpenseBars currency={trends.currency} months={trends.months} />
        ) : (
          <p className="text-sm text-muted">Loading trends…</p>
        )}
      </section>

      <section className="mb-10">
        <h2 className="mb-3 font-[family-name:var(--font-display)] text-lg text-ink">
          Expenses by category
        </h2>
        {loadError && !categoryTrends ? (
          <p className="text-sm text-muted">{loadError}</p>
        ) : categoryTrends ? (
          <CategoryExpenseBars
            currency={categoryTrends.currency}
            categories={categoryTrends.categories}
            defaultCategoryLabel={categoryTrends.defaultCategoryLabel}
          />
        ) : (
          <p className="text-sm text-muted">Loading category expenses…</p>
        )}
      </section>
    </>
  );
}
