"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  apiFetch,
  type ApiAccount,
  type ApiCategory,
} from "@/src/lib/api-client";
import { SplitOverrideEditor } from "@/src/components/SplitOverrideEditor";
import {
  dateTimeLocalToIso,
  toDateTimeLocalValue,
} from "@/src/lib/datetime-local";

type AddTransactionDialogProps = {
  open: boolean;
  onClose: () => void;
};

export function AddTransactionDialog({ open, onClose }: AddTransactionDialogProps) {
  const router = useRouter();
  const titleId = useId();
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<ApiAccount[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [type, setType] = useState<"income" | "expense">("expense");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [amountMajor, setAmountMajor] = useState("");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [showCategoryHelp, setShowCategoryHelp] = useState(false);
  const [effectiveAt, setEffectiveAt] = useState(() => toDateTimeLocalValue());
  const [households, setHouseholds] = useState<{ id: string; name: string }[]>([]);
  const [householdId, setHouseholdId] = useState("");
  const [meId, setMeId] = useState("");
  const [ownerUserId, setOwnerUserId] = useState("");
  const [members, setMembers] = useState<{ userId: string; label?: string }[]>([]);
  const [overrideShares, setOverrideShares] = useState<
    { userId: string; shareBps: number; label?: string }[]
  >([]);
  const [useOverride, setUseOverride] = useState(false);
  const [myAccounts, setMyAccounts] = useState<ApiAccount[]>([]);
  const [myCategories, setMyCategories] = useState<ApiCategory[]>([]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    firstFieldRef.current?.focus();

    void (async () => {
      try {
        const [accRes, catRes, hhRes, meRes] = await Promise.all([
          apiFetch<{ items: ApiAccount[] }>("/api/v1/accounts"),
          apiFetch<{ items: ApiCategory[] }>("/api/v1/categories"),
          apiFetch<{ items: { id: string; name: string }[] }>("/api/v1/households"),
          apiFetch<{ id: string }>("/api/v1/me"),
        ]);
        setMyAccounts(accRes.items);
        setMyCategories(catRes.items);
        setAccounts(accRes.items);
        setCategories(catRes.items);
        setHouseholds(hhRes.items);
        setMeId(meRes.id);
        setOwnerUserId(meRes.id);
        const defaultAcc =
          accRes.items.find((a) => a.isDefault) ?? accRes.items[0];
        if (defaultAcc) setAccountId(defaultAcc.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load form data");
      }
    })();
  }, [open]);

  useEffect(() => {
    const matching = categories.filter((c) => c.kind === type);
    if (!matching.some((c) => c.id === categoryId)) {
      setCategoryId(matching[0]?.id ?? "");
    }
  }, [type, categories, categoryId]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const filteredCategories = categories.filter((c) => c.kind === type);

  function majorToMinorString(major: string, currency: string): string {
    const digits = ["JPY", "KRW", "VND"].includes(currency.toUpperCase()) ? 0 : 2;
    const trimmed = major.trim();
    if (!/^\d+(\.\d+)?$/.test(trimmed)) {
      throw new Error("Enter a valid amount");
    }
    const [whole, frac = ""] = trimmed.split(".");
    if (frac.length > digits) {
      throw new Error("Too many decimal places");
    }
    const padded = frac.padEnd(digits, "0");
    const combined = `${whole}${padded}`.replace(/^0+(?=\d)/, "") || "0";
    if (combined === "0") {
      throw new Error("Amount must be greater than zero");
    }
    return combined;
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const account = accounts.find((a) => a.id === accountId);
    if (!account) {
      setError("Select an account");
      return;
    }
    startTransition(async () => {
      try {
        const amountMinor = majorToMinorString(amountMajor, account.currency);
        const iso = dateTimeLocalToIso(effectiveAt);
        await apiFetch("/api/v1/transactions", {
          method: "POST",
          body: JSON.stringify({
            type,
            title,
            description: description || undefined,
            amountMinor,
            accountId,
            categoryId,
            effectiveAt: iso,
            householdId: householdId || undefined,
            ownerUserId:
              householdId && ownerUserId && ownerUserId !== meId
                ? ownerUserId
                : undefined,
            splitOverride:
              householdId && useOverride
                ? overrideShares.map(({ userId, shareBps }) => ({
                    userId,
                    shareBps,
                  }))
                : undefined,
          }),
        });
        onClose();
        setTitle("");
        setDescription("");
        setAmountMajor("");
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save");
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
          Add transaction
        </h2>
        <p className="mt-1 text-sm text-muted">Income or expense with exact amounts.</p>

        <form className="mt-5 space-y-4" onSubmit={onSubmit}>
          <div className="flex gap-2">
            {(["expense", "income"] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`flex-1 rounded-soft px-3 py-2 text-sm capitalize transition ${
                  type === t
                    ? "bg-accent text-white"
                    : "bg-black/[0.04] text-ink hover:bg-black/[0.06]"
                }`}
                onClick={() => setType(t)}
              >
                {t}
              </button>
            ))}
          </div>

          <label className="block">
            <span className="text-xs font-medium text-muted">Title</span>
            <input
              ref={firstFieldRef}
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
              ref={undefined}
              required
              inputMode="decimal"
              placeholder="0.00"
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
              {accounts.length === 0 ? (
                <option value="">No accounts — set up in Settings</option>
              ) : (
                accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.isDefault ? " (default)" : ""}
                  </option>
                ))
              )}
            </select>
          </label>

          <div className="block">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted">Category</span>
              {(() => {
                const selected = filteredCategories.find((c) => c.id === categoryId);
                if (!selected?.helpText) return null;
                return (
                  <button
                    type="button"
                    aria-label={`Help for ${selected.name}`}
                    title="Show help"
                    onClick={() =>
                      setShowCategoryHelp((v) => !v)
                    }
                    className="rounded border border-line px-1.5 py-0.5 text-xs text-muted hover:text-ink"
                  >
                    Info
                  </button>
                );
              })()}
            </div>
            <select
              required
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setShowCategoryHelp(false);
              }}
              className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
            >
              {filteredCategories.length === 0 ? (
                <option value="">No categories — set up in Settings</option>
              ) : (
                filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))
              )}
            </select>
            {showCategoryHelp
              ? (() => {
                  const selected = filteredCategories.find((c) => c.id === categoryId);
                  return selected?.helpText ? (
                    <p className="mt-1 text-xs text-muted">{selected.helpText}</p>
                  ) : null;
                })()
              : null}
          </div>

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

          <label className="block">
            <span className="text-xs font-medium text-muted">Household (optional)</span>
            <select
              value={householdId}
              onChange={async (e) => {
                const id = e.target.value;
                setHouseholdId(id);
                setUseOverride(false);
                setOwnerUserId(meId);
                setAccounts(myAccounts);
                setCategories(myCategories);
                const defaultAcc =
                  myAccounts.find((a) => a.isDefault) ?? myAccounts[0];
                if (defaultAcc) setAccountId(defaultAcc.id);
                if (!id) {
                  setOverrideShares([]);
                  setMembers([]);
                  return;
                }
                try {
                  const roster = await apiFetch<{
                    items: { userId: string; label: string; shareBps: number }[];
                  }>(`/api/v1/households/${id}/members`);
                  const shares = roster.items.map((s) => ({
                    userId: s.userId,
                    shareBps: s.shareBps,
                    label: s.userId === meId ? "You" : s.label,
                  }));
                  setOverrideShares(shares);
                  setMembers(shares.map((s) => ({ userId: s.userId, label: s.label })));
                } catch {
                  setOverrideShares([]);
                  setMembers([]);
                }
              }}
              className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
              aria-label="Household"
            >
              <option value="">Personal only</option>
              {households.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </label>

          {householdId && type === "expense" ? (
            <label className="block">
              <span className="text-xs font-medium text-muted">Expense for</span>
              <select
                value={ownerUserId || meId}
                onChange={async (e) => {
                  const next = e.target.value;
                  setOwnerUserId(next);
                  if (!householdId || next === meId) {
                    setAccounts(myAccounts);
                    setCategories(myCategories);
                    const defaultAcc =
                      myAccounts.find((a) => a.isDefault) ?? myAccounts[0];
                    if (defaultAcc) setAccountId(defaultAcc.id);
                    return;
                  }
                  try {
                    const [accRes, catRes] = await Promise.all([
                      apiFetch<{ items: ApiAccount[] }>(
                        `/api/v1/households/${householdId}/members/${next}/accounts`,
                      ),
                      apiFetch<{ items: ApiCategory[] }>(
                        `/api/v1/households/${householdId}/members/${next}/categories?kind=expense`,
                      ),
                    ]);
                    setAccounts(accRes.items);
                    setCategories(catRes.items);
                    setAccountId(accRes.items[0]?.id ?? "");
                    setCategoryId(catRes.items[0]?.id ?? "");
                  } catch (err) {
                    setError(
                      err instanceof Error
                        ? err.message
                        : "Failed to load member accounts",
                    );
                  }
                }}
                className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
                data-testid="expense-for"
              >
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.userId === meId ? "Yourself" : (m.label ?? m.userId)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {householdId ? (
            <label className="flex items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={useOverride}
                onChange={(e) => setUseOverride(e.target.checked)}
              />
              Override split for this transaction
            </label>
          ) : null}

          {householdId && useOverride ? (
            <SplitOverrideEditor shares={overrideShares} onChange={setOverrideShares} />
          ) : null}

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
              disabled={pending || !accountId || !categoryId}
              className="rounded-soft bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
        </div>
      </div>
    </div>
  );
}
