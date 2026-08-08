"use client";

import { useState, useTransition } from "react";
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

export function RecurringSettings({
  initialItems,
  accounts,
  categories,
}: RecurringSettingsProps) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<"income" | "expense">("expense");
  const [title, setTitle] = useState("");
  const [amountMajor, setAmountMajor] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [dayOfMonth, setDayOfMonth] = useState("1");

  const filteredCategories = categories.filter((c) => c.kind === kind);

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

  function refresh() {
    startTransition(async () => {
      const res = await apiFetch<{ items: ApiRecurringDefinition[] }>("/api/v1/recurring");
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
            items.map((item) => (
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
            ))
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
                onClick={() => setKind(t)}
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
