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
import { RecurringRuleDialog } from "@/src/components/RecurringRuleDialog";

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

function accountName(accounts: ApiAccount[], id: string) {
  return accounts.find((a) => a.id === id)?.name ?? id.slice(0, 8);
}

export function RecurringSettings({
  initialItems,
  accounts,
  categories,
}: RecurringSettingsProps) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit">("create");
  const [editingRule, setEditingRule] = useState<ApiRecurringDefinition | null>(
    null,
  );

  function refresh() {
    startTransition(async () => {
      const res = await apiFetch<{ items: ApiRecurringDefinition[] }>(
        "/api/v1/recurring",
      );
      setItems(res.items);
      router.refresh();
    });
  }

  function openCreate() {
    setDialogMode("create");
    setEditingRule(null);
    setDialogOpen(true);
  }

  function openEdit(item: ApiRecurringDefinition) {
    setDialogMode("edit");
    setEditingRule(item);
    setDialogOpen(true);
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
    <div className="space-y-6">
      <section>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-lg text-ink">
              Recurring rules
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              Monthly income, expenses, and transfers posted on a calendar day (UTC).
              Generation runs automatically on a background schedule.
            </p>
          </div>
          <button
            type="button"
            data-testid="recurring-add-rule"
            disabled={pending}
            onClick={openCreate}
            className="shrink-0 rounded-soft bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Add rule
          </button>
        </div>

        {error ? (
          <p className="mt-3 text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}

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
              const transferLabel =
                item.kind === "transfer" && item.transferToAccountId
                  ? ` · ${accountName(accounts, item.accountId)} → ${accountName(accounts, item.transferToAccountId)}`
                  : "";
              return (
                <li
                  key={item.id}
                  className="grid grid-cols-[1fr_auto] items-start gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">
                      {item.title}
                      {!item.active ? (
                        <span className="ml-2 rounded-full bg-black/[0.06] px-2 py-0.5 text-xs text-muted">
                          Paused
                        </span>
                      ) : null}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {item.kind} · day {item.dayOfMonth} ·{" "}
                      {formatMoneyDisplay(item.amountMinor, item.currency)}
                      {transferLabel}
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
                    {item.description ? (
                      <p className="truncate text-xs text-muted">{item.description}</p>
                    ) : null}
                    {item.generationWarning ? (
                      <p className="mt-1 text-xs text-danger" role="alert">
                        {item.generationWarning}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => openEdit(item)}
                      className="text-xs text-accent hover:underline"
                    >
                      Edit
                    </button>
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

      <RecurringRuleDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        mode={dialogMode}
        rule={editingRule}
        accounts={accounts}
        categories={categories}
        onSaved={refresh}
      />
    </div>
  );
}
