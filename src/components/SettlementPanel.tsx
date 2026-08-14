"use client";

import { useState } from "react";
import { formatMoneyDisplay } from "@/src/lib/format-money";

type Transfer = {
  id: string;
  fromUserId: string;
  toUserId: string;
  amountMinor: string;
  currency: string;
};

type Settlement = {
  id: string;
  yearMonth: string;
  status: string;
  transfers: Transfer[];
  memberLabels?: Record<string, string>;
};

export function SettlementPanel({ householdId }: { householdId: string }) {
  const [yearMonth, setYearMonth] = useState(() => {
    const now = new Date();
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  });
  const [result, setResult] = useState<Settlement | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function settle() {
    setError(null);
    const res = await fetch(`/api/v1/households/${householdId}/settlements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ yearMonth }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setError(body?.error?.message ?? "Settle failed");
      return;
    }
    setResult((await res.json()) as Settlement);
  }

  async function load() {
    setError(null);
    const res = await fetch(
      `/api/v1/households/${householdId}/settlements/${yearMonth}`,
    );
    if (!res.ok) {
      setResult(null);
      return;
    }
    setResult((await res.json()) as Settlement);
  }

  return (
    <div className="space-y-4 rounded-soft border border-line p-4">
      <h2 className="font-medium text-ink">Settle month (UTC)</h2>
      <label className="block text-sm">
        <span className="text-muted">Year-month</span>
        <input
          className="mt-1 w-full rounded-soft border border-line px-3 py-2"
          value={yearMonth}
          onChange={(e) => setYearMonth(e.target.value)}
          aria-label="Settlement year month"
        />
      </label>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-soft border border-line px-3 py-2 text-sm"
        >
          Load
        </button>
        <button
          type="button"
          onClick={() => void settle()}
          className="rounded-soft bg-accent px-3 py-2 text-sm text-white"
        >
          Settle / re-settle
        </button>
      </div>
      {result ? (
        <div className="space-y-2 text-sm">
          <p>
            Status:{" "}
            <span
              className={
                result.status === "stale" ? "text-amber-700" : "text-ink"
              }
            >
              {result.status}
            </span>
          </p>
          <ul className="space-y-1">
            {result.transfers.map((t) => (
              <li key={t.id}>
                {result.memberLabels?.[t.fromUserId] || "Member"} →{" "}
                {result.memberLabels?.[t.toUserId] || "Member"}{" "}
                {formatMoneyDisplay(t.amountMinor, t.currency)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
