"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  apiFetch,
  type ApiAccount,
  type ApiCategory,
  type ApiTransaction,
} from "@/src/lib/api-client";
import { dateTimeLocalToIso, toDateTimeLocalValue } from "@/src/lib/datetime-local";
import { formatMoneyDisplay } from "@/src/lib/format-money";

type EditTransactionDialogProps = {
  transaction: ApiTransaction | null;
  onClose: () => void;
  onMutated?: () => void;
};

export function EditTransactionDialog({
  transaction,
  onClose,
  onMutated,
}: EditTransactionDialogProps) {
  const router = useRouter();
  const titleId = useId();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<ApiAccount[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [amountMajor, setAmountMajor] = useState("");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [effectiveAt, setEffectiveAt] = useState("");
  const [householdId, setHouseholdId] = useState<string | null>(null);
  const [originalHouseholdId, setOriginalHouseholdId] = useState<string | null>(null);
  const [transferToAccountId, setTransferToAccountId] = useState("");

  useEffect(() => {
    if (!transaction) return;
    setTitle(transaction.title);
    setDescription(transaction.description ?? "");
    setAccountId(transaction.accountId);
    setCategoryId(transaction.categoryId ?? "");
    setEffectiveAt(toDateTimeLocalValue(new Date(transaction.effectiveAt)));
    setHouseholdId(transaction.householdId);
    setOriginalHouseholdId(transaction.householdId);
    setTransferToAccountId(transaction.transferToAccountId ?? "");
    // Convert minor → major for editing (2-digit default display)
    try {
      const minor = BigInt(transaction.amountMinor);
      const digits = 2;
      const scale = 10n ** BigInt(digits);
      const whole = minor / scale;
      const frac = (minor % scale).toString().padStart(digits, "0");
      setAmountMajor(`${whole}.${frac}`);
    } catch {
      setAmountMajor(transaction.amountMinor);
    }
    setError(null);

    void (async () => {
      const ownerId = transaction.userId;
      const hh = transaction.householdId;
      if (ownerId && hh) {
        try {
          const me = await apiFetch<{ id: string }>("/api/v1/me");
          if (ownerId !== me.id) {
            const [accRes, catRes] = await Promise.all([
              apiFetch<{ items: ApiAccount[] }>(
                `/api/v1/households/${hh}/members/${ownerId}/accounts`,
              ),
              apiFetch<{ items: ApiCategory[] }>(
                `/api/v1/households/${hh}/members/${ownerId}/categories?kind=${transaction.type === "income" ? "income" : "expense"}`,
              ),
            ]);
            setAccounts(accRes.items);
            setCategories(catRes.items);
            return;
          }
        } catch {
          // fall through to own accounts
        }
      }
      const [accRes, catRes] = await Promise.all([
        apiFetch<{ items: ApiAccount[] }>("/api/v1/accounts"),
        apiFetch<{ items: ApiCategory[] }>("/api/v1/categories"),
      ]);
      setAccounts(accRes.items);
      setCategories(catRes.items.filter((c) => c.kind === transaction.type));
    })();
  }, [transaction]);

  if (!transaction) return null;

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
    if (!transaction) return;
    setError(null);
    startTransition(async () => {
      try {
        if (originalHouseholdId && householdId === null) {
          const ok = confirm("Removing the household tag will leave household views. Continue?");
          if (!ok) return;
        }
        const isTransfer = transaction.type === "transfer";
        await apiFetch(`/api/v1/transactions/${transaction.id}`, {
          method: "PATCH",
          body: JSON.stringify(
            isTransfer
              ? {
                  title,
                  description: description || null,
                  amountMinor: majorToMinorString(amountMajor),
                  accountId,
                  transferToAccountId,
                  effectiveAt: dateTimeLocalToIso(effectiveAt),
                }
              : {
                  title,
                  description: description || null,
                  amountMinor: majorToMinorString(amountMajor),
                  accountId,
                  categoryId,
                  effectiveAt: dateTimeLocalToIso(effectiveAt),
                  householdId,
                },
          ),
        });
        onClose();
        onMutated?.();
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not update");
      }
    });
  }

  function onDelete() {
    if (!transaction) return;
    if (!confirm("Delete this transaction?")) return;
    startTransition(async () => {
      try {
        await apiFetch(`/api/v1/transactions/${transaction.id}`, {
          method: "DELETE",
        });
        onClose();
        onMutated?.();
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not delete");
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
            Edit transaction
          </h2>
          {transaction.fromRecurring ? (
            <p className="mt-2 text-sm text-muted">
              This save changes only this transaction. The recurring rule and other months stay the same.
            </p>
          ) : null}
          {transaction.createdViaProxy ||
          (transaction.createdByUserId &&
            transaction.userId &&
            transaction.createdByUserId !== transaction.userId) ? (
            <p className="mt-2 text-xs text-muted">
              On behalf of owner · recorded by another household member
            </p>
          ) : null}
          <form className="mt-5 space-y-4" onSubmit={onSubmit}>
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
              <span className="text-xs font-medium text-muted">Description</span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-muted">Amount</span>
              <input
                required
                inputMode="decimal"
                value={amountMajor}
                onChange={(e) => setAmountMajor(e.target.value)}
                className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-muted">Account</span>
              <select
                required
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            {transaction.type === "transfer" ? (
              <label className="block">
                <span className="text-xs font-medium text-muted">To account</span>
                <select
                  required
                  value={transferToAccountId}
                  onChange={(e) => setTransferToAccountId(e.target.value)}
                  className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
            <label className="block">
              <span className="text-xs font-medium text-muted">Category</span>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {(() => {
                const selected = categories.find((c) => c.id === categoryId);
                return selected?.helpText ? (
                  <p className="mt-1 text-xs text-muted">{selected.helpText}</p>
                ) : null;
              })()}
            </label>
            )}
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
            {transaction.type !== "transfer" && (originalHouseholdId || householdId) ? (
              <label className="flex items-center gap-2 text-sm text-muted">
                <input
                  type="checkbox"
                  checked={householdId != null}
                  onChange={(e) => {
                    if (!e.target.checked) {
                      setHouseholdId(null);
                    } else {
                      setHouseholdId(originalHouseholdId ?? householdId);
                    }
                  }}
                />
                Tagged to household
              </label>
            ) : null}
            {error ? (
              <p className="text-sm text-danger" role="alert">
                {error}
              </p>
            ) : null}
            <div className="flex items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={onDelete}
                disabled={pending}
                className="rounded-soft px-3 py-2 text-sm text-danger hover:bg-danger/5"
              >
                Delete
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-soft px-4 py-2 text-sm text-muted hover:bg-black/[0.04]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="rounded-soft bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {pending ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

type TransactionListProps = {
  items: ApiTransaction[];
  variant?: "personal" | "household";
  viewerUserId?: string;
  onMutated?: () => void;
};

export function TransactionList({
  items,
  variant = "personal",
  viewerUserId,
  onMutated,
}: TransactionListProps) {
  const [editing, setEditing] = useState<ApiTransaction | null>(null);

  if (items.length === 0) {
    return <p className="text-sm text-muted">No transactions this month yet.</p>;
  }

  function isShared(tx: ApiTransaction): boolean {
    return tx.type === "settlement" || tx.householdId != null;
  }

  function amountClass(tx: ApiTransaction): string {
    if (tx.type === "transfer") return "text-muted";
    if (tx.type === "income") return "text-success";
    return "text-ink";
  }

  function amountPrefix(tx: ApiTransaction): string {
    if (tx.type === "income") return "+";
    if (tx.type === "transfer") return "−";
    if (tx.type === "expense" || tx.type === "settlement") return "−";
    return "";
  }

  return (
    <>
      <ul className="divide-y divide-line">
        {items.map((tx) => (
          <li key={tx.id} className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-sm font-medium text-ink">{tx.title}</p>
                {variant !== "household" && isShared(tx) ? (
                  <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-accent">
                    Shared
                  </span>
                ) : null}
                {tx.type === "transfer" ? (
                  <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted">
                    Transfer
                  </span>
                ) : null}
                {tx.createdViaProxy &&
                (variant !== "household" ||
                  (viewerUserId != null && tx.userId === viewerUserId)) ? (
                  <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted">
                    Recorded for you
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-muted">
                {tx.type === "transfer" ? "Transfer" : tx.type} ·{" "}
                {new Date(tx.effectiveAt).toLocaleDateString()}
                {tx.owner?.name || tx.owner?.email ? ` · ${tx.owner.name || tx.owner.email}` : ""}
                {tx.createdViaProxy && (tx.recordedBy?.name || tx.recordedBy?.email)
                  ? ` · recorded by ${tx.recordedBy.name || tx.recordedBy.email}`
                  : tx.createdViaProxy
                    ? " · put on the list by a housemate"
                    : ""}
                {!tx.createdViaProxy &&
                tx.lastUpdatedBy &&
                tx.updatedByUserId &&
                tx.updatedByUserId !== tx.userId &&
                (tx.lastUpdatedBy.name || tx.lastUpdatedBy.email)
                  ? ` · updated by ${tx.lastUpdatedBy.name || tx.lastUpdatedBy.email}`
                  : ""}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className={`text-sm tabular-nums ${amountClass(tx)}`}>
                {amountPrefix(tx)}
                {formatMoneyDisplay(tx.amountMinor, tx.currency)}
              </span>
              {tx.type !== "settlement" && (tx.type !== "transfer" || tx.fromRecurring) ? (
                <button
                  type="button"
                  className="text-xs text-accent hover:underline"
                  onClick={() => setEditing(tx)}
                >
                  Edit
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      <EditTransactionDialog
        transaction={editing}
        onClose={() => setEditing(null)}
        onMutated={onMutated}
      />
    </>
  );
}
