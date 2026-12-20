"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import {
  apiFetch,
  type ApiAccount,
  type ApiCategory,
  type ApiRecurringDefinition,
} from "@/src/lib/api-client";
import { majorToMinorString, minorToMajorString } from "@/src/lib/currency-digits";
import { resolveRecurringCategoryId } from "@/src/lib/resolve-recurring-category-id";

export type RecurringKind = "income" | "expense" | "transfer";

type RecurringRuleDialogProps = {
  open: boolean;
  onClose: () => void;
  mode: "create" | "edit";
  rule?: ApiRecurringDefinition | null;
  accounts: ApiAccount[];
  categories: ApiCategory[];
  onSaved: () => void;
};

export function RecurringRuleDialog({
  open,
  onClose,
  mode,
  rule,
  accounts: initialAccounts,
  categories: initialCategories,
  onSaved,
}: RecurringRuleDialogProps) {
  const titleId = useId();
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<RecurringKind>("expense");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [amountMajor, setAmountMajor] = useState("");
  const [myAccounts] = useState(initialAccounts);
  const [myCategories] = useState(initialCategories);
  const [accounts, setAccounts] = useState(initialAccounts);
  const [categories, setCategories] = useState(initialCategories);
  const [accountId, setAccountId] = useState(initialAccounts[0]?.id ?? "");
  const [transferToAccountId, setTransferToAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [dayOfMonth, setDayOfMonth] = useState("1");
  const [households, setHouseholds] = useState<{ id: string; name: string }[]>([]);
  const [householdId, setHouseholdId] = useState("");
  const [meId, setMeId] = useState("");
  const [ownerUserId, setOwnerUserId] = useState("");
  const [members, setMembers] = useState<{ userId: string; label?: string }[]>([]);

  const isEdit = mode === "edit";
  const readOnlyKind = isEdit;
  const readOnlyHousehold = isEdit && Boolean(rule?.householdId);

  useEffect(() => {
    if (!open) return;
    setError(null);
    firstFieldRef.current?.focus();

    void (async () => {
      let resolvedMeId = meId;
      try {
        const [hhRes, meRes] = await Promise.all([
          apiFetch<{ items: { id: string; name: string }[] }>("/api/v1/households"),
          apiFetch<{ id: string }>("/api/v1/me"),
        ]);
        setHouseholds(hhRes.items);
        setMeId(meRes.id);
        resolvedMeId = meRes.id;
        if (mode === "create") {
          setOwnerUserId(meRes.id);
        }
      } catch {
        /* personal rules still work */
      }

      if (mode === "edit" && rule) {
        setKind(rule.kind);
        setTitle(rule.title);
        setDescription(rule.description ?? "");
        setAmountMajor(
          minorToMajorString(rule.amountMinor, rule.currency ?? "EUR"),
        );
        setAccountId(rule.accountId);
        setTransferToAccountId(rule.transferToAccountId ?? "");
        setCategoryId(rule.categoryId ?? "");
        setDayOfMonth(String(rule.dayOfMonth));
        setHouseholdId(rule.householdId ?? "");
        const ruleOwnerId = rule.userId ?? resolvedMeId;
        setOwnerUserId(ruleOwnerId);
        setAccounts(initialAccounts);
        setCategories(initialCategories);
        if (rule.householdId) {
          try {
            const roster = await apiFetch<{
              items: { userId: string; label: string }[];
            }>(`/api/v1/households/${rule.householdId}/members`);
            setMembers(
              roster.items.map((s) => ({
                userId: s.userId,
                label: s.userId === resolvedMeId ? "You" : s.label,
              })),
            );
          } catch {
            setMembers([]);
          }
          if (
            rule.kind === "expense" &&
            ruleOwnerId &&
            resolvedMeId &&
            ruleOwnerId !== resolvedMeId
          ) {
            try {
              const [accRes, catRes] = await Promise.all([
                apiFetch<{ items: ApiAccount[] }>(
                  `/api/v1/households/${rule.householdId}/members/${ruleOwnerId}/accounts`,
                ),
                apiFetch<{ items: ApiCategory[] }>(
                  `/api/v1/households/${rule.householdId}/members/${ruleOwnerId}/categories?kind=expense`,
                ),
              ]);
              setAccounts(accRes.items);
              setCategories(catRes.items);
              if (accRes.items.some((a) => a.id === rule.accountId)) {
                setAccountId(rule.accountId);
              } else {
                setAccountId(accRes.items[0]?.id ?? "");
              }
              const ruleCategoryId = rule.categoryId ?? "";
              if (catRes.items.some((c) => c.id === ruleCategoryId)) {
                setCategoryId(ruleCategoryId);
              } else {
                setCategoryId(resolveRecurringCategoryId("", catRes.items, rule.kind));
              }
            } catch {
              /* keep rule ids; save will surface authz/validation errors */
            }
          }
        }
      } else {
        setKind("expense");
        setTitle("");
        setDescription("");
        setAmountMajor("");
        setAccounts(initialAccounts);
        setCategories(initialCategories);
        const defaultAcc = initialAccounts.find((a) => a.isDefault) ?? initialAccounts[0];
        setAccountId(defaultAcc?.id ?? "");
        setTransferToAccountId(initialAccounts.find((a) => a.id !== defaultAcc?.id)?.id ?? "");
        setCategoryId("");
        setDayOfMonth("1");
        setHouseholdId("");
        setMembers([]);
      }
    })();
  }, [open, mode, rule, initialAccounts, initialCategories, meId]);

  const filteredCategories = categories.filter((c) => c.kind === kind);

  useEffect(() => {
    if (kind === "transfer") return;
    const next = resolveRecurringCategoryId(categoryId, categories, kind);
    if (next !== categoryId) {
      setCategoryId(next);
    }
  }, [kind, categories, categoryId]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function resetOwnerToSelf() {
    setOwnerUserId(meId);
    setAccounts(myAccounts);
    setCategories(myCategories);
    const defaultAcc = myAccounts.find((a) => a.isDefault) ?? myAccounts[0];
    if (defaultAcc) setAccountId(defaultAcc.id);
  }

  async function loadMemberResources(nextOwnerId: string, hhId: string) {
    if (!hhId || nextOwnerId === meId) {
      await resetOwnerToSelf();
      return;
    }
    const [accRes, catRes] = await Promise.all([
      apiFetch<{ items: ApiAccount[] }>(
        `/api/v1/households/${hhId}/members/${nextOwnerId}/accounts`,
      ),
      apiFetch<{ items: ApiCategory[] }>(
        `/api/v1/households/${hhId}/members/${nextOwnerId}/categories?kind=expense`,
      ),
    ]);
    setAccounts(accRes.items);
    setCategories(catRes.items);
    setAccountId(accRes.items[0]?.id ?? "");
    setCategoryId(catRes.items[0]?.id ?? "");
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const selectedAccount = accounts.find((a) => a.id === accountId);
        const amountMinor = majorToMinorString(
          amountMajor,
          selectedAccount?.currency ?? rule?.currency ?? "EUR",
        );
        const body: Record<string, unknown> = {
          title,
          description: description.trim() ? description : null,
          amountMinor,
          accountId,
          dayOfMonth: Number(dayOfMonth),
        };

        if (mode === "create") {
          body.kind = kind;
          if (kind === "transfer") {
            if (accountId === transferToAccountId) {
              setError("Choose two different accounts");
              return;
            }
            body.transferToAccountId = transferToAccountId;
          } else {
            body.categoryId = categoryId || filteredCategories[0]?.id;
            if (householdId) {
              body.householdId = householdId;
              if (kind === "expense" && ownerUserId && ownerUserId !== meId) {
                body.ownerUserId = ownerUserId;
              }
            }
          }
          await apiFetch("/api/v1/recurring", {
            method: "POST",
            body: JSON.stringify(body),
          });
        } else if (rule) {
          if (kind === "transfer") {
            body.transferToAccountId = transferToAccountId;
          } else {
            body.categoryId = categoryId;
          }
          if (kind === "expense" && householdId && ownerUserId) {
            body.ownerUserId = ownerUserId;
          }
          await apiFetch(`/api/v1/recurring/${rule.id}`, {
            method: "PATCH",
            body: JSON.stringify(body),
          });
        }
        onSaved();
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save");
      }
    });
  }

  const dialogTitle = mode === "create" ? "Add recurring rule" : "Edit recurring rule";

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
            {dialogTitle}
          </h2>

          <form className="mt-5 space-y-4" onSubmit={onSubmit}>
            <div className="flex gap-2" role="tablist" aria-label="Rule kind">
              {(["expense", "income", "transfer"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={kind === t}
                  disabled={readOnlyKind}
                  className={`flex-1 rounded-soft px-3 py-2 text-sm capitalize transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    kind === t
                      ? "bg-accent text-white"
                      : "bg-black/[0.04] text-ink hover:bg-black/[0.06]"
                  }`}
                  onClick={() => {
                    if (readOnlyKind) return;
                    setKind(t);
                    if (t === "income" || t === "transfer") {
                      void resetOwnerToSelf();
                      setHouseholdId("");
                      setMembers([]);
                    }
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            {readOnlyKind ? (
              <p className="text-xs text-muted">Type cannot be changed on edit.</p>
            ) : null}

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
              <span className="text-xs font-medium text-muted">Description (optional)</span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                maxLength={2000}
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

            {kind !== "transfer" ? (
              <>
                <label className="block">
                  <span className="text-xs font-medium text-muted">Household</span>
                  <select
                    value={householdId}
                    disabled={readOnlyHousehold}
                    onChange={async (e) => {
                      const id = e.target.value;
                      setHouseholdId(id);
                      setError(null);
                      if (!id) {
                        setMembers([]);
                        await resetOwnerToSelf();
                        return;
                      }
                      try {
                        const roster = await apiFetch<{
                          items: { userId: string; label: string }[];
                        }>(`/api/v1/households/${id}/members`);
                        setMembers(
                          roster.items.map((s) => ({
                            userId: s.userId,
                            label: s.userId === meId ? "You" : s.label,
                          })),
                        );
                        await resetOwnerToSelf();
                      } catch {
                        setMembers([]);
                      }
                    }}
                    className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent disabled:opacity-60"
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
                {readOnlyHousehold ? (
                  <p className="text-xs text-muted">Household cannot be changed on edit.</p>
                ) : null}

                {householdId && kind === "expense" ? (
                  <label className="block">
                    <span className="text-xs font-medium text-muted">Expense for</span>
                    <select
                      value={ownerUserId || meId}
                      onChange={async (e) => {
                        const next = e.target.value;
                        setOwnerUserId(next);
                        setError(null);
                        try {
                          await loadMemberResources(next, householdId);
                        } catch (err) {
                          setError(
                            err instanceof Error ? err.message : "Failed to load member accounts",
                          );
                        }
                      }}
                      className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
                      data-testid="recurring-expense-for"
                    >
                      {members.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.userId === meId ? "Yourself" : (m.label ?? m.userId)}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}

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

                <label className="block">
                  <span className="text-xs font-medium text-muted">Category</span>
                  <select
                    required
                    value={categoryId || filteredCategories[0]?.id || ""}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
                  >
                    {filteredCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <>
                <label className="block">
                  <span className="text-xs font-medium text-muted">From account</span>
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
              </>
            )}

            <label className="block">
              <span className="text-xs font-medium text-muted">Day of month (UTC)</span>
              <input
                type="number"
                required
                min={1}
                max={31}
                value={dayOfMonth}
                onChange={(e) => setDayOfMonth(e.target.value)}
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
                disabled={pending || accounts.length === 0}
                className="rounded-soft bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {pending ? "Saving…" : mode === "create" ? "Add rule" : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
