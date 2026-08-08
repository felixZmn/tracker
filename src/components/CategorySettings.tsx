"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, type ApiCategory } from "@/src/lib/api-client";

type CategorySettingsProps = {
  initialCategories: ApiCategory[];
};

export function CategorySettings({ initialCategories }: CategorySettingsProps) {
  const router = useRouter();
  const [categories, setCategories] = useState(initialCategories);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"income" | "expense">("expense");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        await apiFetch("/api/v1/categories", {
          method: "POST",
          body: JSON.stringify({ name, kind }),
        });
        setName("");
        const res = await apiFetch<{ items: ApiCategory[] }>("/api/v1/categories");
        setCategories(res.items);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not create category");
      }
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-[family-name:var(--font-display)] text-lg text-ink">
          Categories
        </h2>
        <p className="mt-1 text-sm text-muted">
          Personal income and expense labels for transactions.
        </p>
      </div>

      <ul className="divide-y divide-line">
        {categories.map((c) => (
          <li key={c.id} className="flex items-center justify-between py-3 text-sm">
            <span className="font-medium text-ink">{c.name}</span>
            <span className="text-xs capitalize text-muted">{c.kind}</span>
          </li>
        ))}
        {categories.length === 0 ? (
          <li className="py-3 text-sm text-muted">No categories yet.</li>
        ) : null}
      </ul>

      <form className="flex flex-wrap items-end gap-3" onSubmit={onCreate}>
        <label className="block grow">
          <span className="text-xs font-medium text-muted">Name</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Groceries"
            className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-muted">Kind</span>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as "income" | "expense")}
            className="mt-1 rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        </label>
        <button
          type="submit"
          disabled={pending}
          className="rounded-soft bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          Add
        </button>
      </form>
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
