import { formatMoneyDisplay } from "@/src/lib/format-money";

export type WhoOwesObligation = {
  fromUserId: string;
  toUserId: string;
  amountMinor: string;
};

type WhoOwesWhomPanelProps = {
  yearMonth: string;
  currency: string;
  status: "live" | "active" | "stale";
  obligations: WhoOwesObligation[];
  memberLabels?: Record<string, string>;
};

function statusBadge(status: WhoOwesWhomPanelProps["status"]) {
  switch (status) {
    case "live":
      return { label: "Not settled yet", className: "bg-success/10 text-success" };
    case "active":
      return { label: "Settled", className: "bg-accent/10 text-accent" };
    case "stale":
      return { label: "Out of date", className: "bg-black/[0.06] text-muted" };
  }
}

function userLabel(userId: string, labels?: Record<string, string>): string {
  return labels?.[userId] || "Member";
}

export function WhoOwesWhomPanel({
  yearMonth,
  currency,
  status,
  obligations,
  memberLabels,
}: WhoOwesWhomPanelProps) {
  const badge = statusBadge(status);

  return (
    <section className="rounded-soft border border-line bg-surface/80 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-lg text-ink">
            Who owes whom
          </h2>
          <p className="text-xs text-muted">{yearMonth} · UTC month</p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
        >
          {badge.label}
        </span>
      </div>

      {obligations.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted sm:px-5">
          Everyone is square for this month.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {obligations.map((obligation, index) => (
            <li
              key={`${obligation.fromUserId}-${obligation.toUserId}-${index}`}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5"
            >
              <span className="text-ink">
                <span className="font-medium">
                  {userLabel(obligation.fromUserId, memberLabels)}
                </span>
                <span className="text-muted"> owes </span>
                <span className="font-medium">
                  {userLabel(obligation.toUserId, memberLabels)}
                </span>
              </span>
              <span className="tabular-nums text-ink">
                {formatMoneyDisplay(obligation.amountMinor, currency)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
