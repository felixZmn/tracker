"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  apiFetch,
  type ApiAccount,
  type ApiCategory,
  type ApiRecurringDefinition,
} from "@/src/lib/api-client";
import { formatMoneyDisplay } from "@/src/lib/format-money";

type RecurringSettingsProps = {
  initialItems: ApiRecurringDefinition[];
  accounts: ApiAccount[];
  categories: ApiCategory[];
};

function attrLabel(user?: {
  id: string;
  name: string | null;
  email: string | null;
} | null) {
  if (!user) return null;
  return user.name || user.email || user.id.slice(0, 8);
}

export function RecurringSettings({
  initialItems,
  accounts: initialAccounts,
  categories: initialCategories,
}: RecurringSettingsProps) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<"income" | "expense">("expense");
  const [title, setTitle] = useState("");
  const [amountMajor, setAmountMajor] = useState("");
  const [myAccounts] = useState(initialAccounts);
  const [myCategories] = useState(initialCategories);
  const [accounts, setAccounts] = useState(initialAccounts);
  const [categories, setCategories] = useState(initialCategories);
  const [accountId, setAccountId] = useState(initialAccounts[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [dayOfMonth, setDayOfMonth] = useState("1");
  const [households, setHouseholds] = useState<{ id: string; name: string }[]>(
    [],
  );
  const [householdId, setHouseholdId] = useState("");
  const [meId, setMeId] = useState("");
  const [ownerUserId, setOwnerUserId] = useState("");
  const [members, setMembers] = useState<{ userId: string; label?: string }[]>(
    [],
  );

  useEffect(() => {
    void (async () => {
      try {
        const [hhRes, meRes] = await Promise.all([
          apiFetch<{ items: { id: string; name: string }[] }>("/api/v1/households"),
          apiFetch<{ id: string }>("/api/v1/me"),
        ]);
        setHouseholds(hhRes.items);
        setMeId(meRes.id);
        setOwnerUserId(meRes.id);
      } catch {
        /* form still usable for personal rules */
      }
    })();
  }, []);

  const filteredCategories = categories.filter((c) => c.kind === kind);

  useEffect(() => {
    const matching = categories.filter((c) => c.kind === kind);
    if (!matching.some((c) => c.id === categoryId)) {
      setCategoryId(matching[0]?.id ?? "");
    }
  }, [kind, categories, categoryId]);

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

  function refresh() {
    startTransition(async () => {
      const res = await apiFetch<{ items: ApiRecurringDefinition[] }>(
        "/api/v1/recurring",
      );
      setItems(res.items);
      router.refresh();
    });
  }

  function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        await apiFetch("/api/v1/recurring", {
          method: "POST",
          body: JSON.stringify({
            kind,
            title,
            amountMinor: majorToMinorString(amountMajor),
            accountId,
            categoryId: categoryId || filteredCategories[0]?.id,
            dayOfMonth: Number(dayOfMonth),
            active: true,
            householdId: householdId || undefined,
            ownerUserId:
              householdId &&
              kind === "expense" &&
              ownerUserId &&
              ownerUserId !== meId
                ? ownerUserId
                : undefined,
          }),
        });
        setTitle("");
        setAmountMajor("");
        refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not create");
      }
    });
  }

  function toggleActive(item: ApiRecurringDefinition) {
    startTransition(async () => {
      try {
        await apiFetch(`/api/v1/recurring/${item.id}`, {
          method: "PATCH",
          body: JSON.stringify({ active: !item.active }),
        });
        refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not update");
      }
    });
  }

  function onDelete(id: string) {
    if (!confirm("Delete this recurring rule?")) return;
    startTransition(async () => {
      try {
        await apiFetch(`/api/v1/recurring/${id}`, { method: "DELETE" });
        refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not delete");
      }
    });
  }

  return (
    <div className="space-y-8">
      <section>
        <h2 className="font-[family-name:var(--font-display)] text-lg text-ink">
          Recurring rules
        </h2>
        <p className="mt-1 text-sm text-muted">
          Monthly income or expenses posted on a calendar day (UTC). Runs when you open the dashboard.
        </p>
        <ul className="mt-4 divide-y divide-line rounded-soft border border-line">
          {items.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted">No recurring rules yet.</li>
          ) : (
            items.map((item) => {
              const ownerName = attrLabel(item.owner);
              const recorderName = attrLabel(item.recordedBy);
              const isProxy =
                Boolean(item.userId) &&
                Boolean(item.createdByUserId) &&
                item.userId !== item.createdByUserId;
              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-ink">
                      {item.title}
                      {!item.active ? (
                        <span className="ml-2 rounded-full bg-black/[0.06] px-2 py-0.5 text-xs text-muted">
                          Paused
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-muted">
                      {item.kind} · day {item.dayOfMonth} ·{" "}
                      {formatMoneyDisplay(item.amountMinor, item.currency)}
                      {item.householdId ? " · household" : ""}
                      {isProxy
                        ? ownerName
                          ? ` · for ${ownerName}`
                          : " · for another member"
                        : ""}
                      {isProxy && recorderName
                        ? ` · recorded by ${recorderName}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => toggleActive(item)}
                      className="text-xs text-accent hover:underline"
                    >
                      {item.active ? "Pause" : "Resume"}
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => onDelete(item.id)}
                      className="text-xs text-danger hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </section>

      <section>
        <h2 className="font-[family-name:var(--font-display)] text-lg text-ink">
          Add recurring rule
        </h2>
        <form className="mt-4 space-y-4" onSubmit={onCreate}>
          <div className="flex gap-2">
            {(["expense", "income"] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`flex-1 rounded-soft px-3 py-2 text-sm capitalize transition ${
                  kind === t
                    ? "bg-accent text-white"
                    : "bg-black/[0.04] text-ink hover:bg-black/[0.06]"
                }`}
                onClick={() => {
                  setKind(t);
                  if (t === "income") {
                    void resetOwnerToSelf();
                  }
                }}
              >
                {t}
              </button>
            ))}
          </div>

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
              value={amountMajor}
              onChange={(e) => setAmountMajor(e.target.value)}
              className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-muted">Household</span>
            <select
              value={householdId}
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
                  const hist = await apiFetch<{
                    items: {
                      shares: { userId: string; shareBps: number }[];
                      effectiveTo: string | null;
                    }[];
                  }>(`/api/v1/households/${id}/split-ratios`);
                  const current =
                    hist.items.find((v) => v.effectiveTo === null) ?? hist.items[0];
                  const shares = (current?.shares ?? []).map((s) => ({
                    userId: s.userId,
                    label: s.userId === meId ? "You" : s.userId.slice(0, 8),
                  }));
                  setMembers(shares);
                  await resetOwnerToSelf();
                } catch {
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
                      err instanceof Error
                        ? err.message
                        : "Failed to load member accounts",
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

          <button
            type="submit"
            disabled={pending || accounts.length === 0}
            className="rounded-soft bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {pending ? "Saving…" : "Add rule"}
          </button>
        </form>
      </section>
    </div>
  );
}
