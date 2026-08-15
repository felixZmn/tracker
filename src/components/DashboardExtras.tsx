"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AccountBalanceList } from "@/src/components/AccountBalanceList";
import { TransferDialog } from "@/src/components/TransferDialog";
import { apiFetch } from "@/src/lib/api-client";

type DashboardExtrasProps = {
  yearMonth: string;
};

type BalancesResponse = {
  currency: string;
  totalBalanceMinor: string;
  accounts: {
    accountId: string;
    name: string;
    currentBalanceMinor: string;
    openingBalanceMinor: string;
  }[];
};

export function DashboardExtras({ yearMonth }: DashboardExtrasProps) {
  const router = useRouter();
  const [transferOpen, setTransferOpen] = useState(false);
  const [balances, setBalances] = useState<BalancesResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        await apiFetch("/api/v1/recurring/run-due", { method: "POST" }).catch(() => {});
        const balRes = await apiFetch<BalancesResponse>("/api/v1/dashboard/balances");
        setBalances(balRes);
        router.refresh();
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Could not load dashboard data");
      }
    })();
  }, [yearMonth, router]);

  return (
    <>
      <section className="mb-10">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-[family-name:var(--font-display)] text-lg text-ink">
            Account balances
          </h2>
          <button
            type="button"
            onClick={() => setTransferOpen(true)}
            className="rounded-soft border border-line bg-surface px-3 py-1.5 text-sm text-ink transition hover:border-accent/30"
          >
            Transfer
          </button>
        </div>
        {loadError && !balances ? (
          <p className="text-sm text-muted">{loadError}</p>
        ) : balances ? (
          <AccountBalanceList
            accounts={balances.accounts.map((a) => ({
              name: a.name,
              currentBalanceMinor: a.currentBalanceMinor,
              currency: balances.currency,
            }))}
            totalBalanceMinor={balances.totalBalanceMinor}
            currency={balances.currency}
          />
        ) : (
          <p className="text-sm text-muted">Loading balances…</p>
        )}
      </section>

      <TransferDialog open={transferOpen} onClose={() => setTransferOpen(false)} />
    </>
  );
}
