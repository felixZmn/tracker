"use client";

import { useEffect, useState } from "react";
import { CashflowSankey } from "@/src/components/CashflowSankey";
import { IncomeExpenseBars } from "@/src/components/IncomeExpenseBars";
import { CategoryExpenseBars } from "@/src/components/CategoryExpenseBars";
import { WhoOwesWhomPanel } from "@/src/components/WhoOwesWhomPanel";
import { apiFetch, type ApiCashflow } from "@/src/lib/api-client";

type HouseholdDashboardViewProps = {
  householdId: string;
  householdName: string;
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

type WhoOwesResponse = {
  yearMonth: string;
  currency: string;
  status: "live" | "active" | "stale";
  obligations: {
    fromUserId: string;
    toUserId: string;
    amountMinor: string;
  }[];
  memberLabels?: Record<string, string>;
};

type CategoryTrendsResponse = {
  currency: string;
  defaultCategoryLabel: string | null;
  categories: {
    label: string;
    months: { yearMonth: string; expenseTotalMinor: string }[];
  }[];
};

export function HouseholdDashboardView({
  householdId,
  householdName,
  yearMonth,
}: HouseholdDashboardViewProps) {
  const [cashflow, setCashflow] = useState<ApiCashflow | null>(null);
  const [trends, setTrends] = useState<TrendsResponse | null>(null);
  const [categoryTrends, setCategoryTrends] = useState<CategoryTrendsResponse | null>(null);
  const [whoOwes, setWhoOwes] = useState<WhoOwesResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      setError(null);
      try {
        const [cf, tr, cat, wo] = await Promise.all([
          apiFetch<ApiCashflow>(
            `/api/v1/households/${householdId}/dashboard/cashflow?yearMonth=${encodeURIComponent(yearMonth)}`,
          ),
          apiFetch<TrendsResponse>(
            `/api/v1/households/${householdId}/dashboard/trends?endMonth=${encodeURIComponent(yearMonth)}&months=6`,
          ),
          apiFetch<CategoryTrendsResponse>(
            `/api/v1/households/${householdId}/dashboard/category-trends?endMonth=${encodeURIComponent(yearMonth)}&months=6`,
          ),
          apiFetch<WhoOwesResponse>(
            `/api/v1/households/${householdId}/dashboard/who-owes-whom?yearMonth=${encodeURIComponent(yearMonth)}`,
          ),
        ]);
        setCashflow(cf);
        setTrends(tr);
        setCategoryTrends(cat);
        setWhoOwes(wo);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load household dashboard");
      }
    })();
  }, [householdId, yearMonth]);

  if (error) {
    return <p className="text-sm text-danger">{error}</p>;
  }

  return (
    <div className="space-y-10">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-tight text-ink">
          {householdName}
        </h1>
        <p className="mt-1 text-sm text-muted">Household overview · {yearMonth}</p>
      </header>

      <section>
        {cashflow ? (
          <CashflowSankey data={cashflow} />
        ) : (
          <p className="text-sm text-muted">Loading cashflow…</p>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-[family-name:var(--font-display)] text-lg text-ink">
          Income vs expenses
        </h2>
        {trends ? (
          <IncomeExpenseBars currency={trends.currency} months={trends.months} />
        ) : (
          <p className="text-sm text-muted">Loading trends…</p>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-[family-name:var(--font-display)] text-lg text-ink">
          Expenses by category
        </h2>
        {categoryTrends ? (
          <CategoryExpenseBars
            currency={categoryTrends.currency}
            categories={categoryTrends.categories}
            defaultCategoryLabel={categoryTrends.defaultCategoryLabel}
          />
        ) : (
          <p className="text-sm text-muted">Loading category expenses…</p>
        )}
      </section>

      <section>
        {whoOwes ? (
          <WhoOwesWhomPanel
            yearMonth={whoOwes.yearMonth}
            currency={whoOwes.currency}
            status={whoOwes.status}
            obligations={whoOwes.obligations}
            memberLabels={whoOwes.memberLabels}
          />
        ) : (
          <p className="text-sm text-muted">Loading obligations…</p>
        )}
      </section>
    </div>
  );
}
