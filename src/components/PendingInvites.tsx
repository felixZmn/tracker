"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SplitOverrideEditor, formatSharePercent } from "@/src/components/SplitOverrideEditor";

type Share = { userId: string; shareBps: number; label?: string };

type Invite = {
  id: string;
  householdId: string;
  status: string;
  expiresAt: string | null;
  household: { name: string; currency: string };
  suggestedShares: Share[];
};

function apiErrorMessage(body: unknown, fallback: string) {
  if (
    body &&
    typeof body === "object" &&
    "error" in body &&
    body.error &&
    typeof body.error === "object" &&
    "message" in body.error &&
    typeof body.error.message === "string"
  ) {
    return friendlyInviteError(body.error.message);
  }
  return fallback;
}

function friendlyInviteError(message: string) {
  if (/currency/i.test(message)) {
    return "Your personal currency must match this household before you can join.";
  }
  if (/shareBps|10000/i.test(message)) {
    return "The split must add up to 100%.";
  }
  if (/not pending|expired/i.test(message)) {
    return "This invite is no longer available.";
  }
  return message;
}

export function PendingInvites() {
  const router = useRouter();
  const [invites, setInvites] = useState<Invite[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Share[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [currencyHint, setCurrencyHint] = useState(false);

  async function load() {
    const invRes = await fetch("/api/v1/invites/pending").catch(() => null);
    if (invRes?.ok) {
      const data = (await invRes.json()) as { items: Invite[] };
      setInvites(data.items);
      setDrafts(Object.fromEntries(data.items.map((inv) => [inv.id, inv.suggestedShares ?? []])));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function accept(invite: Invite) {
    setError(null);
    setCurrencyHint(false);
    setBusyId(invite.id);
    try {
      const shares = drafts[invite.id] ?? invite.suggestedShares;
      const res = await fetch(`/api/v1/invites/${invite.id}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shares }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const message = apiErrorMessage(body, "Could not accept invite");
        setError(message);
        setCurrencyHint(/currency/i.test(message));
        return;
      }
      const data = (await res.json()) as { householdId: string };
      router.push(`/households/${data.householdId}/dashboard`);
    } finally {
      setBusyId(null);
    }
  }

  async function decline(invite: Invite) {
    setError(null);
    setCurrencyHint(false);
    setBusyId(invite.id);
    try {
      const res = await fetch(`/api/v1/invites/${invite.id}/decline`, {
        method: "POST",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(apiErrorMessage(body, "Could not decline invite"));
        return;
      }
      await load();
    } finally {
      setBusyId(null);
    }
  }

  if (invites.length === 0) return null;

  return (
    <section className="rounded-soft border border-line px-4 py-3">
      <h2 className="text-sm font-medium text-ink">Invites</h2>
      <ul className="mt-3 space-y-4">
        {invites.map((inv) => {
          const shares = drafts[inv.id] ?? inv.suggestedShares ?? [];
          const total = shares.reduce((acc, s) => acc + s.shareBps, 0);
          const complete = total === 10000;
          const busy = busyId === inv.id;
          return (
            <li key={inv.id} className="space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-ink">{inv.household.name}</p>
                  <p className="text-sm text-muted">{inv.household.currency}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="rounded-soft px-3 py-1.5 text-sm text-muted hover:bg-black/[0.04] disabled:opacity-50"
                    disabled={busy}
                    onClick={() => void decline(inv)}
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    className="rounded-soft bg-accent px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                    disabled={busy || !complete}
                    onClick={() => void accept(inv)}
                  >
                    {busy ? "Working…" : "Accept"}
                  </button>
                </div>
              </div>
              {shares.length > 0 ? (
                <SplitOverrideEditor
                  shares={shares}
                  onChange={(next) => setDrafts((prev) => ({ ...prev, [inv.id]: next }))}
                />
              ) : (
                <p className="text-xs text-muted">
                  Suggested split:{" "}
                  {(inv.suggestedShares ?? [])
                    .map((s) => `${s.label ?? "Member"} ${formatSharePercent(s.shareBps)}`)
                    .join(" · ")}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {error ? (
        <p className="mt-3 text-sm text-danger" role="alert">
          {error}
          {currencyHint ? (
            <>
              {" "}
              <Link href="/settings" className="underline">
                Open settings
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
    </section>
  );
}
