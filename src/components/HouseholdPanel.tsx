"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  SplitOverrideEditor,
  formatSharePercent,
} from "@/src/components/SplitOverrideEditor";

type Household = { id: string; name: string; currency: string };
type Share = { userId: string; shareBps: number; label?: string };
type SplitVersion = {
  id: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  shares: Share[];
};
type RosterMember = {
  userId: string;
  displayName?: string | null;
  email?: string | null;
  label: string;
  shareBps: number;
};
type PendingInvite = { id: string; inviteeEmail: string; expiresAt: string | null };
type Roster = { items: RosterMember[]; pendingInvites: PendingInvite[] };
type ConfirmExit = {
  householdId: string;
  targetUserId: string;
  targetLabel: string;
  kind: "leave" | "remove";
  remainingShares: Share[];
};

function apiError(body: unknown, fallback: string) {
  if (
    body &&
    typeof body === "object" &&
    "error" in body &&
    body.error &&
    typeof body.error === "object" &&
    "message" in body.error &&
    typeof body.error.message === "string"
  ) {
    return body.error.message;
  }
  return fallback;
}

function memberLabel(member: RosterMember, meId: string | null) {
  if (member.userId === meId) return "You";
  return member.label;
}

function scaleRemainingShares(remaining: Share[]): Share[] {
  if (remaining.length === 0) return [];
  const ordered = [...remaining].sort((a, b) =>
    a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0,
  );
  const total = ordered.reduce((acc, s) => acc + s.shareBps, 0);
  if (total === 0) {
    const base = Math.floor(10000 / ordered.length);
    const shares = ordered.map((s) => ({ ...s, shareBps: base }));
    let rem = 10000 - base * shares.length;
    let i = 0;
    while (rem > 0) {
      shares[i % shares.length]!.shareBps += 1;
      rem -= 1;
      i += 1;
    }
    return shares;
  }
  const scaled = ordered.map((s) => ({
    ...s,
    shareBps: Math.floor((s.shareBps * 10000) / total),
  }));
  let leftover = 10000 - scaled.reduce((acc, s) => acc + s.shareBps, 0);
  let i = 0;
  while (leftover > 0) {
    scaled[i % scaled.length]!.shareBps += 1;
    leftover -= 1;
    i += 1;
  }
  return scaled;
}

export function HouseholdPanel() {
  const [items, setItems] = useState<Household[]>([]);
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("EUR");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteForId, setInviteForId] = useState<string | null>(null);
  const [rosters, setRosters] = useState<Record<string, Roster>>({});
  const [drafts, setDrafts] = useState<Record<string, Share[]>>({});
  const [history, setHistory] = useState<Record<string, SplitVersion[]>>({});
  const [meId, setMeId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmExit | null>(null);

  const loadHousehold = useCallback(async (householdId: string, sessionUserId: string) => {
    const [rosterRes, histRes] = await Promise.all([
      fetch(`/api/v1/households/${householdId}/members`),
      fetch(`/api/v1/households/${householdId}/split-ratios`),
    ]);
    if (rosterRes.ok) {
      const roster = (await rosterRes.json()) as Roster;
      setRosters((prev) => ({ ...prev, [householdId]: roster }));
      setDrafts((prev) => ({
        ...prev,
        [householdId]: roster.items.map((m) => ({
          userId: m.userId,
          shareBps: m.shareBps,
          label: memberLabel(m, sessionUserId),
        })),
      }));
    }
    if (histRes.ok) {
      const data = (await histRes.json()) as { items: SplitVersion[] };
      setHistory((prev) => ({ ...prev, [householdId]: data.items }));
    }
  }, []);

  const load = useCallback(async () => {
    const [hRes, meRes] = await Promise.all([fetch("/api/v1/households"), fetch("/api/v1/me")]);
    let sessionUserId: string | null = null;
    if (meRes.ok) {
      const me = (await meRes.json()) as { id: string };
      sessionUserId = me.id;
      setMeId(me.id);
    }
    if (!hRes.ok) return;
    const data = (await hRes.json()) as { items: Household[] };
    setItems(data.items);
    if (sessionUserId) {
      await Promise.all(data.items.map((h) => loadHousehold(h.id, sessionUserId!)));
    }
  }, [loadHousehold]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash || items.length === 0) return;
    document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [items, rosters]);

  async function createHousehold(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/v1/households", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, currency }),
    });
    if (!res.ok) {
      setError(apiError(await res.json().catch(() => null), "Could not create household"));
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
      setError(apiError(await res.json().catch(() => null), "Invite failed"));
      return;
    }
    setInviteEmail("");
    if (meId) await loadHousehold(householdId, meId);
  }

  async function saveSplit(householdId: string) {
    const shares = drafts[householdId] ?? [];
    const total = shares.reduce((acc, s) => acc + s.shareBps, 0);
    if (total !== 10000) {
      setError("The split must add up to 100%.");
      return;
    }
    setError(null);
    setSavingId(householdId);
    try {
      const res = await fetch(`/api/v1/households/${householdId}/split-ratios`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shares: shares.map((s) => ({ userId: s.userId, shareBps: s.shareBps })),
        }),
      });
      if (!res.ok) {
        setError(apiError(await res.json().catch(() => null), "Could not save split"));
        return;
      }
      if (meId) await loadHousehold(householdId, meId);
    } finally {
      setSavingId(null);
    }
  }

  function openExit(household: Household, member: RosterMember) {
    const roster = rosters[household.id];
    const remaining = (roster?.items ?? [])
      .filter((m) => m.userId !== member.userId)
      .map((m) => ({
        userId: m.userId,
        shareBps: m.shareBps,
        label: memberLabel(m, meId),
      }));
    const scaled =
      remaining.length > 0
        ? scaleRemainingShares(remaining).map((s) => ({
            ...s,
            label: remaining.find((r) => r.userId === s.userId)?.label,
          }))
        : [];
    setConfirm({
      householdId: household.id,
      targetUserId: member.userId,
      targetLabel: memberLabel(member, meId),
      kind: member.userId === meId ? "leave" : "remove",
      remainingShares: scaled,
    });
    setError(null);
  }

  async function confirmExit() {
    if (!confirm) return;
    const total = confirm.remainingShares.reduce((acc, s) => acc + s.shareBps, 0);
    const body =
      confirm.remainingShares.length > 0 && total === 10000
        ? {
            shares: confirm.remainingShares.map((s) => ({
              userId: s.userId,
              shareBps: s.shareBps,
            })),
          }
        : undefined;
    const res = await fetch(
      `/api/v1/households/${confirm.householdId}/members/${confirm.targetUserId}`,
      {
        method: "DELETE",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      },
    );
    if (!res.ok) {
      setError(
        apiError(
          await res.json().catch(() => null),
          confirm.kind === "leave" ? "Could not leave household" : "Could not remove member",
        ),
      );
      return;
    }
    setConfirm(null);
    await load();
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
          {items.map((h) => {
            const roster = rosters[h.id];
            const draft = drafts[h.id] ?? [];
            const versions = history[h.id] ?? [];
            return (
              <li
                key={h.id}
                id={`household-${h.id}`}
                className="scroll-mt-4 rounded-soft border border-line p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-ink">{h.name}</p>
                    <p className="text-sm text-muted">{h.currency}</p>
                  </div>
                  <div className="flex gap-2">
                    <Link href={`/households/${h.id}/dashboard`} className="text-sm text-accent">
                      Dashboard
                    </Link>
                    <Link href={`/households/${h.id}/settle`} className="text-sm text-accent">
                      Settle
                    </Link>
                  </div>
                </div>

                {roster ? (
                  <div className="mt-4 space-y-3">
                    <h3 className="text-sm font-medium text-ink">Members</h3>
                    <ul className="space-y-2">
                      {roster.items.map((m) => (
                        <li
                          key={m.userId}
                          className="flex flex-wrap items-center justify-between gap-2 text-sm"
                        >
                          <span className="text-ink">
                            {memberLabel(m, meId)}{" "}
                            <span className="text-muted">
                              ({formatSharePercent(m.shareBps)})
                            </span>
                          </span>
                          <button
                            type="button"
                            className="text-sm text-danger"
                            onClick={() => openExit(h, m)}
                          >
                            {m.userId === meId ? "Leave" : "Remove"}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {roster.pendingInvites.length > 0 ? (
                      <div>
                        <h3 className="text-sm font-medium text-ink">Pending invites</h3>
                        <ul className="mt-1 space-y-1 text-sm text-muted">
                          {roster.pendingInvites.map((p) => (
                            <li key={p.id}>{p.inviteeEmail}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {draft.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    <SplitOverrideEditor
                      shares={draft}
                      onChange={(shares) =>
                        setDrafts((prev) => ({ ...prev, [h.id]: shares }))
                      }
                    />
                    <button
                      type="button"
                      className="rounded-soft bg-accent px-3 py-1.5 text-sm text-white disabled:opacity-50"
                      disabled={savingId === h.id}
                      onClick={() => void saveSplit(h.id)}
                    >
                      {savingId === h.id ? "Saving…" : "Save default split"}
                    </button>
                  </div>
                ) : null}

                {versions.length > 0 ? (
                  <ul className="mt-3 space-y-2 text-xs text-muted">
                    {versions.map((v) => (
                      <li key={v.id}>
                        {new Date(v.effectiveFrom).toLocaleDateString()} →{" "}
                        {v.effectiveTo ? new Date(v.effectiveTo).toLocaleDateString() : "current"}
                        :{" "}
                        {v.shares
                          .map(
                            (s) =>
                              `${s.label ?? "Member"} ${formatSharePercent(s.shareBps)}`,
                          )
                          .join(" · ")}
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="mt-3 flex gap-2">
                  <input
                    className="flex-1 rounded-soft border border-line px-3 py-1.5 text-sm"
                    placeholder="Invite by email"
                    value={inviteForId === h.id ? inviteEmail : ""}
                    onFocus={() => setInviteForId(h.id)}
                    onChange={(e) => {
                      setInviteForId(h.id);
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
              </li>
            );
          })}
        </ul>
      </section>

      {confirm ? (
        <div
          className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-title"
        >
          <div className="w-full max-w-md space-y-4 rounded-soft border border-line bg-canvas p-4">
            <h2 id="exit-title" className="font-medium text-ink">
              {confirm.kind === "leave"
                ? "Leave this household?"
                : `Remove ${confirm.targetLabel} from this household?`}
            </h2>
            <p className="text-sm text-muted">
              {confirm.kind === "leave"
                ? "You will lose access to this household. Personal transactions stay on your list."
                : `${confirm.targetLabel} will lose access. Their personal transactions stay on their list.`}
            </p>
            {confirm.remainingShares.length > 0 ? (
              <SplitOverrideEditor
                shares={confirm.remainingShares}
                onChange={(shares) =>
                  setConfirm((prev) => (prev ? { ...prev, remainingShares: shares } : prev))
                }
              />
            ) : (
              <p className="text-sm text-danger">The last remaining member cannot leave.</p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="rounded-soft border border-line px-3 py-1.5 text-sm"
                onClick={() => setConfirm(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="rounded-soft bg-danger px-3 py-1.5 text-sm text-white"
                onClick={() => void confirmExit()}
              >
                {confirm.kind === "leave" ? "Leave" : "Remove"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
