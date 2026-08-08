"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, type ApiAccount } from "@/src/lib/api-client";

type AccountSettingsProps = {
  initialAccounts: ApiAccount[];
  currency: string | null;
  currencyLocked: boolean;
};

export function AccountSettings({
  initialAccounts,
  currency,
  currencyLocked,
}: AccountSettingsProps) {
  const router = useRouter();
  const [accounts, setAccounts] = useState(initialAccounts);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [currencyValue, setCurrencyValue] = useState(currency ?? "EUR");
  const [currencyError, setCurrencyError] = useState<string | null>(null);

  function refreshAccounts() {
    startTransition(async () => {
      const res = await apiFetch<{ items: ApiAccount[] }>("/api/v1/accounts");
      setAccounts(res.items);
      router.refresh();
    });
  }

  function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        await apiFetch("/api/v1/accounts", {
          method: "POST",
          body: JSON.stringify({ name, isDefault: accounts.length === 0 }),
        });
        setName("");
        refreshAccounts();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not create account");
      }
    });
  }

  function onSetDefault(accountId: string) {
    startTransition(async () => {
      try {
        await apiFetch(`/api/v1/accounts/${accountId}/default`, {
          method: "PUT",
        });
        refreshAccounts();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not set default");
      }
    });
  }

  function onSaveCurrency(e: React.FormEvent) {
    e.preventDefault();
    setCurrencyError(null);
    startTransition(async () => {
      try {
        await apiFetch("/api/v1/me/currency", {
          method: "PUT",
          body: JSON.stringify({ currency: currencyValue }),
        });
        router.refresh();
      } catch (err) {
        setCurrencyError(
          err instanceof Error ? err.message : "Could not update currency",
        );
      }
    });
  }

  return (
    <div className="space-y-8">
      <section>
        <h2 className="font-[family-name:var(--font-display)] text-lg text-ink">
          Currency
        </h2>
        <p className="mt-1 text-sm text-muted">
          {currencyLocked
            ? "Currency is locked after your first transaction."
            : "Choose your personal currency before recording transactions."}
        </p>
        <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={onSaveCurrency}>
          <label className="block">
            <span className="text-xs font-medium text-muted">ISO code</span>
            <input
              value={currencyValue}
              onChange={(e) => setCurrencyValue(e.target.value.toUpperCase())}
              maxLength={3}
              disabled={currencyLocked || pending}
              className="mt-1 block w-24 rounded-soft border border-line bg-white px-3 py-2 text-sm uppercase outline-none focus:border-accent disabled:opacity-60"
            />
          </label>
          {!currencyLocked ? (
            <button
              type="submit"
              disabled={pending}
              className="rounded-soft bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              Save currency
            </button>
          ) : null}
        </form>
        {currencyError ? (
          <p className="mt-2 text-sm text-danger" role="alert">
            {currencyError}
          </p>
        ) : null}
      </section>

      <section>
        <h2 className="font-[family-name:var(--font-display)] text-lg text-ink">
          Accounts
        </h2>
        <p className="mt-1 text-sm text-muted">
          Settlement posts to your default account.
        </p>
        <ul className="mt-4 divide-y divide-line">
          {accounts.map((a) => (
            <li
              key={a.id}
              className="flex items-center justify-between gap-3 py-3 text-sm"
            >
              <div>
                <p className="font-medium text-ink">{a.name}</p>
                <p className="text-xs text-muted">
                  {a.currency}
                  {a.isDefault ? " · default" : ""}
                </p>
              </div>
              {!a.isDefault ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => onSetDefault(a.id)}
                  className="text-xs text-accent hover:underline"
                >
                  Make default
                </button>
              ) : (
                <span className="text-xs text-muted">Default</span>
              )}
            </li>
          ))}
          {accounts.length === 0 ? (
            <li className="py-3 text-sm text-muted">No accounts yet.</li>
          ) : null}
        </ul>

        <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={onCreate}>
          <label className="block grow">
            <span className="text-xs font-medium text-muted">New account</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Checking"
              disabled={!currency}
              className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent disabled:opacity-60"
            />
          </label>
          <button
            type="submit"
            disabled={pending || !currency}
            className="rounded-soft bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Add
          </button>
        </form>
        {error ? (
          <p className="mt-2 text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
        {!currency ? (
          <p className="mt-2 text-sm text-muted">Set a currency before adding accounts.</p>
        ) : null}
      </section>
    </div>
  );
}
