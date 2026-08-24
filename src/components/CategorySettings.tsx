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
  const [helpText, setHelpText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [openHelpId, setOpenHelpId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editHelp, setEditHelp] = useState("");

  async function refresh() {
    const res = await apiFetch<{ items: ApiCategory[] }>("/api/v1/categories");
    setCategories(res.items);
    router.refresh();
  }

  function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        await apiFetch("/api/v1/categories", {
          method: "POST",
          body: JSON.stringify({
            name,
            kind,
            helpText: helpText.trim() ? helpText : null,
          }),
        });
        setName("");
        setHelpText("");
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not create category");
      }
    });
  }

  function startEdit(c: ApiCategory) {
    setEditingId(c.id);
    setEditName(c.name);
    setEditHelp(c.helpText ?? "");
    setError(null);
  }

  function saveEdit(categoryId: string) {
    setError(null);
    startTransition(async () => {
      try {
        await apiFetch(`/api/v1/categories/${categoryId}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: editName,
            helpText: editHelp.trim() ? editHelp : null,
          }),
        });
        setEditingId(null);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not update category");
      }
    });
  }

  function archiveCategory(categoryId: string) {
    setError(null);
    startTransition(async () => {
      try {
        await apiFetch(`/api/v1/categories/${categoryId}`, {
          method: "PATCH",
          body: JSON.stringify({ archived: true }),
        });
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not archive category");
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
          <li key={c.id} className="py-3 text-sm">
            {editingId === c.id ? (
              <div className="space-y-2">
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
                />
                <textarea
                  value={editHelp}
                  onChange={(e) => setEditHelp(e.target.value)}
                  placeholder="Help text (optional)"
                  rows={2}
                  className="w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => saveEdit(c.id)}
                    className="rounded-soft bg-accent px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="rounded-soft border border-line px-3 py-1.5 text-xs text-muted"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-medium text-ink">{c.name}</span>
                  <span className="text-xs capitalize text-muted">{c.kind}</span>
                  {c.helpText ? (
                    <button
                      type="button"
                      aria-label={`Help for ${c.name}`}
                      title="Show help"
                      onClick={() =>
                        setOpenHelpId((id) => (id === c.id ? null : c.id))
                      }
                      className="rounded border border-line px-1.5 py-0.5 text-xs text-muted hover:text-ink"
                    >
                      Info
                    </button>
                  ) : null}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => startEdit(c)}
                    className="text-xs text-accent hover:underline disabled:opacity-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => archiveCategory(c.id)}
                    className="text-xs text-muted hover:text-danger disabled:opacity-50"
                  >
                    Archive
                  </button>
                </div>
              </div>
            )}
            {openHelpId === c.id && c.helpText ? (
              <p className="mt-2 text-xs text-muted">{c.helpText}</p>
            ) : null}
          </li>
        ))}
        {categories.length === 0 ? (
          <li className="py-3 text-sm text-muted">No categories yet.</li>
        ) : null}
      </ul>

      <form className="space-y-3" onSubmit={onCreate}>
        <div className="flex flex-wrap items-end gap-3">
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
        </div>
        <label className="block">
          <span className="text-xs font-medium text-muted">Help text (optional)</span>
          <textarea
            value={helpText}
            onChange={(e) => setHelpText(e.target.value)}
            rows={2}
            placeholder="When to use this category"
            className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
          />
        </label>
      </form>
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
