"use client";

import { useEffect, useState } from "react";

type Invite = {
  id: string;
  householdId: string;
  status: string;
  household: { name: string; currency: string };
};

export function PendingInvites() {
  const [invites, setInvites] = useState<Invite[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/v1/me");
    if (!res.ok) return;
    // Load via a lightweight list endpoint pattern: reuse households page fetch
    // Pending invites are loaded from a dedicated client call when available.
    const invRes = await fetch("/api/v1/invites/pending").catch(() => null);
    if (invRes?.ok) {
      const data = (await invRes.json()) as { items: Invite[] };
      setInvites(data.items);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function accept(invite: Invite) {
    setError(null);
    // Fetch current household members via split history is not available pre-accept;
    // equal 50/50 with creator requires inviter id — accept UI collects shares on households page.
    setError("Open Households to accept with a full split (10000 bps).");
    void invite;
  }

  if (invites.length === 0) return null;

  return (
    <section className="mb-6 rounded-soft border border-line bg-white/60 p-4">
      <h2 className="text-sm font-medium text-ink">Pending household invites</h2>
      <ul className="mt-2 space-y-2">
        {invites.map((inv) => (
          <li key={inv.id} className="flex items-center justify-between gap-3 text-sm">
            <span>
              {inv.household.name} ({inv.household.currency})
            </span>
            <button
              type="button"
              className="rounded-soft bg-accent px-3 py-1 text-white"
              onClick={() => void accept(inv)}
            >
              Review
            </button>
          </li>
        ))}
      </ul>
      {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
    </section>
  );
}
