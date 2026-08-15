import type { ReactNode } from "react";
import { formatMoneyDisplay } from "@/src/lib/format-money";
import { barHeightRatio, barScaleTicks } from "@/src/lib/bar-scale";

export const BAR_PLOT_HEIGHT_CLASS = "h-32";

type BarChartPlotProps = {
  currency: string;
  maxMinor: bigint;
  children: ReactNode;
};

export function BarChartPlot({ currency, maxMinor, children }: BarChartPlotProps) {
  const ticks = barScaleTicks(maxMinor);
  const showScale = ticks.length > 0;

  return (
    <div className="flex gap-2 sm:gap-3">
      {showScale ? (
        <div
          className={`${BAR_PLOT_HEIGHT_CLASS} relative shrink-0`}
          aria-hidden="true"
        >
          <span className="invisible block text-[10px] tabular-nums leading-none">
            {formatMoneyDisplay(ticks[ticks.length - 1]!.toString(), currency)}
          </span>
          {ticks.map((tick) => (
            <span
              key={tick.toString()}
              className="absolute right-0 translate-y-1/2 text-[10px] tabular-nums leading-none text-muted"
              style={{
                bottom: `${barHeightRatio(tick, maxMinor) * 100}%`,
              }}
            >
              {formatMoneyDisplay(tick.toString(), currency)}
            </span>
          ))}
        </div>
      ) : null}
      <div className="relative min-w-0 flex-1">
        {showScale ? (
          <div
            className={`pointer-events-none absolute inset-x-0 top-0 ${BAR_PLOT_HEIGHT_CLASS}`}
            aria-hidden="true"
          >
            {ticks.map((tick) => (
              <div
                key={tick.toString()}
                className="absolute inset-x-0 border-t border-line"
                style={{
                  bottom: `${barHeightRatio(tick, maxMinor) * 100}%`,
                }}
              />
            ))}
          </div>
        ) : null}
        <div className="relative flex items-end justify-between gap-2 sm:gap-4">
          {children}
        </div>
      </div>
    </div>
  );
}
