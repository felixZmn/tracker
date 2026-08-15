"use client";

import { useCallback, useEffect, useState } from "react";
import { formatMoneyDisplay } from "@/src/lib/format-money";
import { apiFetch, ApiClientError } from "@/src/lib/api-client";
import {
  canStartSettleAttempt,
  mapSettleUiStatus,
  obligationLine,
  sanitizeSettleError,
  settlePrimaryAction,
  type SettleUiStatus,
  type WhoOwesWireStatus,
} from "@/src/lib/settle-view";

type Obligation = {
  fromUserId: string;
  toUserId: string;
  amountMinor: string;
};

type Transfer = {
  id: string;
  fromUserId: string;
  toUserId: string;
  amountMinor: string;
  currency: string;
};

type WhoOwesResponse = {
  yearMonth: string;
  currency: string;
  status: WhoOwesWireStatus;
  obligations: Obligation[];
  memberLabels?: Record<string, string>;
};

type SettlementResponse = {
  id: string;
  yearMonth: string;
  status: string;
  transfers: Transfer[];
  memberLabels?: Record<string, string>;
};

type SettlementPanelProps = {
  householdId: string;
  yearMonth: string;
  viewerUserId: string;
};

function statusCopy(ui: SettleUiStatus): string {
  if (ui === "not_settled") return "Not settled yet";
  if (ui === "settled") return "Settled";
  return "Out of date";
}

function ObligationList({
  items,
  viewerUserId,
  memberLabels,
  currency,
  empty,
}: {
  items: Obligation[];
  viewerUserId: string;
  memberLabels?: Record<string, string>;
  currency: string;
  empty: string;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-muted">{empty}</p>;
  }
  return (
    <ul className="divide-y divide-line rounded-soft border border-line">
      {items.map((row, index) => (
        <li
          key={`${row.fromUserId}-${row.toUserId}-${index}`}
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
        >
          <span className="text-ink">
            {obligationLine({
              viewerUserId,
              fromUserId: row.fromUserId,
              toUserId: row.toUserId,
              memberLabels,
            })}
          </span>
          <span className="tabular-nums text-ink">
            {formatMoneyDisplay(row.amountMinor, currency)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function SettlementPanel({
  householdId,
  yearMonth,
  viewerUserId,
}: SettlementPanelProps) {
  const [whoOwes, setWhoOwes] = useState<WhoOwesResponse | null>(null);
  const [settlement, setSettlement] = useState<SettlementResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [inFlight, setInFlight] = useState(false);
  const [settlingYearMonth, setSettlingYearMonth] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    yearMonth: string;
    message: string;
  } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const loadSnapshot = useCallback(async () => {
    setLoadError(null);
    try {
      const live = await apiFetch<WhoOwesResponse>(
        `/api/v1/households/${householdId}/dashboard/who-owes-whom?yearMonth=${encodeURIComponent(yearMonth)}`,
      );
      setWhoOwes(live);
      if (live.status === "live") {
        setSettlement(null);
        return;
      }
      try {
        const recorded = await apiFetch<SettlementResponse>(
          `/api/v1/households/${householdId}/settlements/${encodeURIComponent(yearMonth)}`,
        );
        setSettlement(recorded);
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 404) {
          setSettlement(null);
          return;
        }
        throw err;
      }
    } catch (err) {
      setWhoOwes(null);
      setSettlement(null);
      setLoadError(
        sanitizeSettleError(err instanceof Error ? err.message : null),
      );
    }
  }, [householdId, yearMonth]);

  useEffect(() => {
    void loadSnapshot();
    setConfirmOpen(false);
    setFeedback((prev) => (prev && prev.yearMonth !== yearMonth ? null : prev));
  }, [loadSnapshot, yearMonth]);

  const uiStatus: SettleUiStatus | null = whoOwes
    ? mapSettleUiStatus(whoOwes.status)
    : null;
  const action = whoOwes ? settlePrimaryAction(whoOwes.status) : "none";
  const labels = {
    ...(whoOwes?.memberLabels ?? {}),
    ...(settlement?.memberLabels ?? {}),
  };
  const currency = whoOwes?.currency ?? settlement?.transfers[0]?.currency ?? "EUR";
  const liveAsObligations: Obligation[] = whoOwes?.obligations ?? [];
  const recordedAsObligations: Obligation[] = (settlement?.transfers ?? []).map(
    (t) => ({
      fromUserId: t.fromUserId,
      toUserId: t.toUserId,
      amountMinor: t.amountMinor,
    }),
  );

  const busy = inFlight && settlingYearMonth === yearMonth;
  const shownFeedback =
    feedback && feedback.yearMonth === yearMonth ? feedback : null;

  async function postSettle() {
    if (!canStartSettleAttempt(inFlight)) {
      return;
    }
    setInFlight(true);
    setSettlingYearMonth(yearMonth);
    setFeedback(null);
    try {
      const posted = await apiFetch<SettlementResponse>(
        `/api/v1/households/${householdId}/settlements`,
        {
          method: "POST",
          body: JSON.stringify({ yearMonth }),
        },
      );
      setSettlement(posted);
      setWhoOwes((prev) =>
        prev ? { ...prev, status: "active", yearMonth } : prev,
      );
      setFeedback({
        kind: "success",
        yearMonth,
        message: `Settled ${yearMonth}. Payments were recorded on each member’s default account.`,
      });
      setConfirmOpen(false);
      await loadSnapshot();
    } catch (err) {
      const raw =
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : null;
      setFeedback({
        kind: "error",
        yearMonth,
        message: sanitizeSettleError(raw),
      });
    } finally {
      setInFlight(false);
      setSettlingYearMonth(null);
    }
  }

  function onSettleClick() {
    if (action === "settle") {
      void postSettle();
      return;
    }
    if (action === "resettle") {
      setConfirmOpen(true);
    }
  }

  return (
    <div className="space-y-4 rounded-soft border border-line bg-surface/80 p-4 shadow-soft sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-[family-name:var(--font-display)] text-lg text-ink">
          Settle this month
        </h2>
        {uiStatus ? (
          <span className="rounded-full bg-black/[0.06] px-2.5 py-0.5 text-xs font-medium text-ink">
            {statusCopy(uiStatus)}
          </span>
        ) : null}
      </div>

      {loadError ? <p className="text-sm text-red-600">{loadError}</p> : null}

      {uiStatus === "out_of_date" ? (
        <p className="text-sm text-muted">
          Household activity changed after this month was settled. Recorded
          payments are out of date; the current live list is what Re-settle
          would record.
        </p>
      ) : null}

      {uiStatus === "settled" || uiStatus === "out_of_date" ? (
        <section className="space-y-2">
          <h3 className="text-sm font-medium text-ink">Recorded payments</h3>
          <ObligationList
            items={recordedAsObligations}
            viewerUserId={viewerUserId}
            memberLabels={labels}
            currency={currency}
            empty="Everyone is square for this month."
          />
        </section>
      ) : null}

      {uiStatus === "not_settled" || uiStatus === "out_of_date" ? (
        <section className="space-y-2">
          <h3 className="text-sm font-medium text-ink">
            {uiStatus === "out_of_date" ? "Current live obligations" : "Who owes whom"}
          </h3>
          <ObligationList
            items={liveAsObligations}
            viewerUserId={viewerUserId}
            memberLabels={labels}
            currency={currency}
            empty="Everyone is square for this month."
          />
        </section>
      ) : null}

      {shownFeedback ? (
        <p
          className={
            shownFeedback.kind === "error"
              ? "text-sm text-red-600"
              : "text-sm text-success"
          }
        >
          {shownFeedback.message}
        </p>
      ) : null}

      {confirmOpen && action === "resettle" ? (
        <div className="space-y-3 rounded-soft border border-line p-3">
          <p className="text-sm text-ink">
            Re-settle replaces the previous recorded payments with these live
            obligations:
          </p>
          <ObligationList
            items={liveAsObligations}
            viewerUserId={viewerUserId}
            memberLabels={labels}
            currency={currency}
            empty="Everyone is square for this month."
          />
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-soft border border-line px-3 py-2 text-sm"
              onClick={() => setConfirmOpen(false)}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="button"
              className="rounded-soft bg-accent px-3 py-2 text-sm text-white disabled:opacity-60"
              onClick={() => void postSettle()}
              disabled={busy}
            >
              {busy ? "Settling…" : "Confirm re-settle"}
            </button>
          </div>
        </div>
      ) : null}

      {action === "settle" ? (
        <button
          type="button"
          className="rounded-soft bg-accent px-3 py-2 text-sm text-white disabled:opacity-60"
          onClick={onSettleClick}
          disabled={busy}
        >
          {busy ? "Settling…" : "Settle"}
        </button>
      ) : null}

      {action === "resettle" && !confirmOpen ? (
        <button
          type="button"
          className="rounded-soft bg-accent px-3 py-2 text-sm text-white disabled:opacity-60"
          onClick={onSettleClick}
          disabled={busy}
        >
          Re-settle
        </button>
      ) : null}
    </div>
  );
}
