"use client";

import Link from "next/link";

type MonthSwitcherProps = {
  yearMonth: string;
  /** Base path without query string, e.g. `/dashboard` or `/households/abc/dashboard` */
  basePath?: string;
};

function shiftMonth(yearMonth: string, delta: number): string {
  const [y, m] = yearMonth.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + delta, 1));
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${yy}-${mm}`;
}

function labelFor(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, 1));
  return date.toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function MonthSwitcher({ yearMonth, basePath = "/dashboard" }: MonthSwitcherProps) {
  const prev = shiftMonth(yearMonth, -1);
  const next = shiftMonth(yearMonth, 1);

  return (
    <div className="flex items-center gap-3">
      <Link
        href={`${basePath}?month=${prev}`}
        className="rounded-soft px-2.5 py-1.5 text-sm text-muted transition hover:bg-black/[0.04] hover:text-ink"
        aria-label="Previous month"
      >
        ←
      </Link>
      <h1 className="min-w-[10rem] text-center font-[family-name:var(--font-display)] text-2xl tracking-tight text-ink">
        {labelFor(yearMonth)}
      </h1>
      <Link
        href={`${basePath}?month=${next}`}
        className="rounded-soft px-2.5 py-1.5 text-sm text-muted transition hover:bg-black/[0.04] hover:text-ink"
        aria-label="Next month"
      >
        →
      </Link>
    </div>
  );
}
