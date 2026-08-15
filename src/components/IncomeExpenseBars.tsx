import { formatMoneyDisplay } from "@/src/lib/format-money";
import { barHeightRatio, maxMinorFromStrings } from "@/src/lib/bar-scale";
import {
  BAR_PLOT_HEIGHT_CLASS,
  BarChartPlot,
} from "@/src/components/BarChartPlot";

export type TrendMonth = {
  yearMonth: string;
  incomeTotalMinor: string;
  expenseTotalMinor: string;
};

type IncomeExpenseBarsProps = {
  currency: string;
  months: TrendMonth[];
};

function monthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", {
    month: "short",
    timeZone: "UTC",
  });
}

export function IncomeExpenseBars({ currency, months }: IncomeExpenseBarsProps) {
  if (months.length === 0) {
    return (
      <p className="text-sm text-muted">No trend data for this period.</p>
    );
  }

  const maxMinor = maxMinorFromStrings(
    months.flatMap((month) => [month.incomeTotalMinor, month.expenseTotalMinor]),
  );

  return (
    <div className="rounded-soft border border-line bg-surface/80 p-4 shadow-soft sm:p-5">
      <BarChartPlot currency={currency} maxMinor={maxMinor}>
        {months.map((month) => {
          const incomeRatio = barHeightRatio(BigInt(month.incomeTotalMinor), maxMinor);
          const expenseRatio = barHeightRatio(BigInt(month.expenseTotalMinor), maxMinor);
          return (
            <div
              key={month.yearMonth}
              className="flex min-w-0 flex-1 flex-col items-center gap-2"
            >
              <div
                className={`flex ${BAR_PLOT_HEIGHT_CLASS} w-full items-end justify-center gap-1 sm:gap-1.5`}
                role="img"
                aria-label={`${monthLabel(month.yearMonth)} income ${formatMoneyDisplay(month.incomeTotalMinor, currency)}, expenses ${formatMoneyDisplay(month.expenseTotalMinor, currency)}`}
              >
                <div
                  className="w-3 rounded-t-sm bg-accent/80 sm:w-4"
                  style={{ height: `${Math.round(incomeRatio * 100)}%` }}
                  title={`Income ${formatMoneyDisplay(month.incomeTotalMinor, currency)}`}
                />
                <div
                  className="w-3 rounded-t-sm bg-danger/70 sm:w-4"
                  style={{ height: `${Math.round(expenseRatio * 100)}%` }}
                  title={`Expenses ${formatMoneyDisplay(month.expenseTotalMinor, currency)}`}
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
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-accent/80" />
          Income
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-danger/70" />
          Expenses
        </span>
      </div>
    </div>
  );
}
