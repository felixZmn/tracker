"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatSharePercent } from "@/src/components/SplitOverrideEditor";

type Household = { id: string; name: string; currency: string };
type SplitVersion = {
  id: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  shares: { userId: string; shareBps: number }[];
};

export function HouseholdPanel() {
  const [items, setItems] = useState<Household[]>([]);
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("EUR");
  const [inviteEmail, setInviteEmail] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, setHistory] = useState<SplitVersion[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const hRes = await fetch("/api/v1/households");
    if (hRes.ok) {
      const data = (await hRes.json()) as { items: Household[] };
      setItems(data.items);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createHousehold(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/v1/households", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, currency }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setError(body?.error?.message ?? "Could not create household");
      return;
    }
    setName("");
    await load();
  }

  async function invite(householdId: string) {
    setError(null);
    const res = await fetch(`/api/v1/households/${householdId}/invites`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: inviteEmail }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(body?.error?.message ?? "Invite failed");
      return;
    }
    setInviteEmail("");
  }

  async function loadHistory(householdId: string) {
    setSelectedId(householdId);
    const res = await fetch(`/api/v1/households/${householdId}/split-ratios`);
    if (res.ok) {
      const data = (await res.json()) as { items: SplitVersion[] };
      setHistory(data.items);
    }
  }

  return (
    <div className="space-y-8">
      <form
        onSubmit={(e) => void createHousehold(e)}
        className="space-y-3 rounded-soft border border-line p-4"
      >
        <h2 className="font-medium text-ink">Create household</h2>
        <input
          className="w-full rounded-soft border border-line px-3 py-2"
          placeholder="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          aria-label="Household name"
        />
        <input
          className="w-full rounded-soft border border-line px-3 py-2"
          placeholder="Currency"
          value={currency}
          onChange={(e) => setCurrency(e.target.value.toUpperCase())}
          required
          aria-label="Household currency"
        />
        <button type="submit" className="rounded-soft bg-accent px-4 py-2 text-sm text-white">
          Create
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="font-medium text-ink">Your households</h2>
        <ul className="space-y-3">
          {items.map((h) => (
            <li key={h.id} className="rounded-soft border border-line p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-ink">{h.name}</p>
                  <p className="text-sm text-muted">{h.currency}</p>
                </div>
                <div className="flex gap-2">
                  <Link href={`/households/${h.id}/dashboard`} className="text-sm text-accent">
                    Dashboard
                  </Link>
                  <button
                    type="button"
                    className="text-sm text-accent"
                    onClick={() => void loadHistory(h.id)}
                  >
                    Split history
                  </button>
                  <Link href={`/households/${h.id}/settle`} className="text-sm text-accent">
                    Settle
                  </Link>
                </div>
              </div>
              <div className="mt-3 flex gap-2">
                <input
                  className="flex-1 rounded-soft border border-line px-3 py-1.5 text-sm"
                  placeholder="Invite by email"
                  value={selectedId === h.id ? inviteEmail : ""}
                  onFocus={() => setSelectedId(h.id)}
                  onChange={(e) => {
                    setSelectedId(h.id);
                    setInviteEmail(e.target.value);
                  }}
                  aria-label={`Invite email for ${h.name}`}
                />
                <button
                  type="button"
                  className="rounded-soft border border-line px-3 py-1.5 text-sm"
                  onClick={() => void invite(h.id)}
                >
                  Invite
                </button>
              </div>
              {selectedId === h.id && history.length > 0 ? (
                <ul className="mt-3 space-y-2 text-xs text-muted">
                  {history.map((v) => (
                    <li key={v.id}>
                      {new Date(v.effectiveFrom).toLocaleDateString()} →{" "}
                      {v.effectiveTo ? new Date(v.effectiveTo).toLocaleDateString() : "current"}:{" "}
                      {v.shares.map((s) => formatSharePercent(s.shareBps)).join(" / ")}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}
