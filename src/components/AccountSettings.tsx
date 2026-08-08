"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, type ApiAccount } from "@/src/lib/api-client";
import { formatMoneyDisplay } from "@/src/lib/format-money";

type AccountSettingsProps = {
  initialAccounts: ApiAccount[];
  currency: string | null;
  currencyLocked: boolean;
};

function minorToMajorInput(amountMinor: string | undefined): string {
  if (!amountMinor) return "0.00";
  try {
    const minor = BigInt(amountMinor);
    const negative = minor < 0n;
    const abs = negative ? -minor : minor;
    const whole = abs / 100n;
    const frac = (abs % 100n).toString().padStart(2, "0");
    return `${negative ? "-" : ""}${whole}.${frac}`;
  } catch {
    return "0.00";
  }
}

function majorToMinorString(major: string): string {
  const trimmed = major.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error("Enter a valid amount");
  }
  const negative = trimmed.startsWith("-");
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [whole, frac = ""] = unsigned.split(".");
  if (frac.length > 2) throw new Error("Too many decimal places");
  const padded = frac.padEnd(2, "0");
  const combined = `${whole}${padded}`.replace(/^0+(?=\d)/, "") || "0";
  return negative ? `-${combined}` : combined;
}

type AccountRowProps = {
  account: ApiAccount;
  pending: boolean;
  onUpdated: () => void;
  onSetDefault: (accountId: string) => void;
};

function AccountRow({ account, pending, onUpdated, onSetDefault }: AccountRowProps) {
  const [editing, setEditing] = useState(false);
  const [openingMajor, setOpeningMajor] = useState(
    minorToMajorInput(account.openingBalanceMinor),
  );
  const [rowError, setRowError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function onSaveOpening(e: React.FormEvent) {
    e.preventDefault();
    setRowError(null);
    startTransition(async () => {
      try {
        await apiFetch(`/api/v1/accounts/${account.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            openingBalanceMinor: majorToMinorString(openingMajor),
          }),
        });
        setEditing(false);
        onUpdated();
      } catch (err) {
        setRowError(err instanceof Error ? err.message : "Could not save");
      }
    });
  }

  return (
    <li className="py-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-medium text-ink">{account.name}</p>
          <p className="text-xs text-muted">
            {account.currency}
            {account.isDefault ? " · default" : ""}
            {account.currentBalanceMinor != null
              ? ` · ${formatMoneyDisplay(account.currentBalanceMinor, account.currency)}`
              : ""}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {!account.isDefault ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => onSetDefault(account.id)}
              className="text-xs text-accent hover:underline"
            >
              Make default
            </button>
          ) : (
            <span className="text-xs text-muted">Default</span>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={() => setEditing((v) => !v)}
            className="text-xs text-accent hover:underline"
          >
            {editing ? "Cancel" : "Opening balance"}
          </button>
        </div>
      </div>
      {editing ? (
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={onSaveOpening}>
          <label className="block grow">
            <span className="text-xs font-medium text-muted">Opening balance</span>
            <input
              inputMode="decimal"
              value={openingMajor}
              onChange={(e) => setOpeningMajor(e.target.value)}
              className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-1.5 text-sm outline-none focus:border-accent"
            />
          </label>
          <button
            type="submit"
            disabled={pending}
            className="rounded-soft bg-accent px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
          >
            Save
          </button>
          {rowError ? (
            <p className="w-full text-xs text-danger" role="alert">
              {rowError}
            </p>
          ) : null}
        </form>
      ) : null}
    </li>
  );
}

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
          Opening balance can be negative (e.g. credit card). Settlement posts to your default account.
        </p>
        <ul className="mt-4 divide-y divide-line">
          {accounts.map((a) => (
            <AccountRow
              key={a.id}
              account={a}
              pending={pending}
              onUpdated={refreshAccounts}
              onSetDefault={onSetDefault}
            />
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
