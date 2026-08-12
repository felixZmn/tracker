"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, type ApiAccount } from "@/src/lib/api-client";
import {
  dateTimeLocalToIso,
  toDateTimeLocalValue,
} from "@/src/lib/datetime-local";

type TransferDialogProps = {
  open: boolean;
  onClose: () => void;
};

export function TransferDialog({ open, onClose }: TransferDialogProps) {
  const router = useRouter();
  const titleId = useId();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<ApiAccount[]>([]);
  const [fromAccountId, setFromAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [title, setTitle] = useState("Transfer");
  const [amountMajor, setAmountMajor] = useState("");
  const [effectiveAt, setEffectiveAt] = useState(() => toDateTimeLocalValue());

  useEffect(() => {
    if (!open) return;
    setError(null);
    void (async () => {
      try {
        const res = await apiFetch<{ items: ApiAccount[] }>("/api/v1/accounts");
        setAccounts(res.items);
        const defaultAcc = res.items.find((a) => a.isDefault) ?? res.items[0];
        const second = res.items.find((a) => a.id !== defaultAcc?.id);
        if (defaultAcc) setFromAccountId(defaultAcc.id);
        if (second) setToAccountId(second.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load accounts");
      }
    })();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  function majorToMinorString(major: string): string {
    const trimmed = major.trim();
    if (!/^\d+(\.\d+)?$/.test(trimmed)) {
      throw new Error("Enter a valid amount");
    }
    const [whole, frac = ""] = trimmed.split(".");
    if (frac.length > 2) throw new Error("Too many decimal places");
    const padded = frac.padEnd(2, "0");
    const combined = `${whole}${padded}`.replace(/^0+(?=\d)/, "") || "0";
    if (combined === "0") throw new Error("Amount must be greater than zero");
    return combined;
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (fromAccountId === toAccountId) {
      setError("Choose two different accounts");
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        await apiFetch("/api/v1/transfers", {
          method: "POST",
          body: JSON.stringify({
            fromAccountId,
            toAccountId,
            amountMinor: majorToMinorString(amountMajor),
            title,
            effectiveAt: dateTimeLocalToIso(effectiveAt),
          }),
        });
        onClose();
        setAmountMajor("");
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not transfer");
      }
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/30 p-4 sm:items-center"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="my-auto flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col overflow-hidden rounded-soft border border-line bg-surface shadow-soft"
      >
        <div className="min-h-0 overflow-y-auto p-5 sm:p-6">
        <h2 id={titleId} className="font-[family-name:var(--font-display)] text-xl text-ink">
          Transfer between accounts
        </h2>
        <p className="mt-1 text-sm text-muted">
          Move money between your accounts. Transfers do not affect income or expense totals.
        </p>

        <form className="mt-5 space-y-4" onSubmit={onSubmit}>
          <label className="block">
            <span className="text-xs font-medium text-muted">From</span>
            <select
              required
              value={fromAccountId}
              onChange={(e) => setFromAccountId(e.target.value)}
              className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-muted">To</span>
            <select
              required
              value={toAccountId}
              onChange={(e) => setToAccountId(e.target.value)}
              className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-muted">Title</span>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-muted">Amount</span>
            <input
              required
              inputMode="decimal"
              placeholder="0.00"
              value={amountMajor}
              onChange={(e) => setAmountMajor(e.target.value)}
              className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-muted">Date</span>
            <input
              type="datetime-local"
              required
              value={effectiveAt}
              onChange={(e) => setEffectiveAt(e.target.value)}
              className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
            />
          </label>

          {error ? (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-soft px-4 py-2 text-sm text-muted hover:bg-black/[0.04]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending || accounts.length < 2}
              className="rounded-soft bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {pending ? "Transferring…" : "Transfer"}
            </button>
          </div>
        </form>
        </div>
      </div>
    </div>
  );
}
