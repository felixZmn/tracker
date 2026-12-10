"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SplitOverrideEditor, formatSharePercent } from "@/src/components/SplitOverrideEditor";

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
type PendingInvite = {
  id: string;
  inviteeEmail: string | null;
  inviteeLabel?: string | null;
  expiresAt: string | null;
};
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

export function HouseholdPanel({
  householdId,
  createOnly = false,
}: {
  householdId?: string;
  createOnly?: boolean;
}) {
  const router = useRouter();
  const [household, setHousehold] = useState<Household | null>(null);
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("EUR");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteUserId, setInviteUserId] = useState("");
  const [roster, setRoster] = useState<Roster | null>(null);
  const [draft, setDraft] = useState<Share[]>([]);
  const [versions, setVersions] = useState<SplitVersion[]>([]);
  const [meId, setMeId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmExit | null>(null);
  const [showSplitHistory, setShowSplitHistory] = useState(false);

  const loadHousehold = useCallback(async (id: string, sessionUserId: string) => {
    const [listRes, rosterRes, histRes] = await Promise.all([
      fetch("/api/v1/households"),
      fetch(`/api/v1/households/${id}/members`),
      fetch(`/api/v1/households/${id}/split-ratios`),
    ]);
    if (listRes.ok) {
      const data = (await listRes.json()) as { items: Household[] };
      setHousehold(data.items.find((h) => h.id === id) ?? null);
    }
    if (rosterRes.ok) {
      const next = (await rosterRes.json()) as Roster;
      setRoster(next);
      setDraft(
        next.items.map((m) => ({
          userId: m.userId,
          shareBps: m.shareBps,
          label: memberLabel(m, sessionUserId),
        })),
      );
    }
    if (histRes.ok) {
      const data = (await histRes.json()) as { items: SplitVersion[] };
      setVersions(data.items);
    }
  }, []);

  const load = useCallback(async () => {
    const meRes = await fetch("/api/v1/me");
    let sessionUserId: string | null = null;
    if (meRes.ok) {
      const me = (await meRes.json()) as { id: string };
      sessionUserId = me.id;
      setMeId(me.id);
    }
    if (createOnly || !householdId || !sessionUserId) return;
    await loadHousehold(householdId, sessionUserId);
  }, [createOnly, householdId, loadHousehold]);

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
      setError(apiError(await res.json().catch(() => null), "Could not create household"));
      return;
    }
    const created = (await res.json()) as { id: string };
    setName("");
    router.push(`/households/${created.id}/dashboard`);
  }

  async function invite() {
    if (!householdId) return;
    setError(null);
    const byUserId = inviteUserId.trim();
    const byEmail = inviteEmail.trim();
    if (Boolean(byUserId) === Boolean(byEmail)) {
      setError("Provide either an email or a user id, not both.");
      return;
    }
    const res = await fetch(`/api/v1/households/${householdId}/invites`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(byUserId ? { inviteeUserId: byUserId } : { email: byEmail }),
    });
    if (!res.ok) {
      setError(apiError(await res.json().catch(() => null), "Invite failed"));
      return;
    }
    setInviteEmail("");
    setInviteUserId("");
    if (meId) await loadHousehold(householdId, meId);
  }

  async function saveSplit() {
    if (!householdId) return;
    const total = draft.reduce((acc, s) => acc + s.shareBps, 0);
    if (total !== 10000) {
      setError("The split must add up to 100%.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/households/${householdId}/split-ratios`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shares: draft.map((s) => ({ userId: s.userId, shareBps: s.shareBps })),
        }),
      });
      if (!res.ok) {
        setError(apiError(await res.json().catch(() => null), "Could not save split"));
        return;
      }
      if (meId) await loadHousehold(householdId, meId);
    } finally {
      setSaving(false);
    }
  }

  function openExit(member: RosterMember) {
    if (!household) return;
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
    if (confirm.kind === "leave") {
      router.push("/households");
      return;
    }
    if (meId && householdId) await loadHousehold(householdId, meId);
  }

  const pastSplits = versions.filter((v) => v.effectiveTo != null);

  const createForm = (
    <section>
      <h2 className="font-[family-name:var(--font-display)] text-lg text-ink">Create household</h2>
      <p className="mt-1 text-sm text-muted">Start another shared household with its own members and split.</p>
      <form
        onSubmit={(e) => void createHousehold(e)}
        className="mt-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"
      >
        <label className="block grow">
          <span className="text-xs font-medium text-muted">Name</span>
          <input
            className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
            placeholder="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            aria-label="Household name"
          />
        </label>
        <label className="block sm:w-28">
          <span className="text-xs font-medium text-muted">Currency</span>
          <input
            className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm uppercase outline-none focus:border-accent"
            placeholder="EUR"
            value={currency}
            onChange={(e) => setCurrency(e.target.value.toUpperCase())}
            required
            aria-label="Household currency"
          />
        </label>
        <button
          type="submit"
          className="rounded-soft bg-accent px-4 py-2 text-sm font-medium text-white"
        >
          Create
        </button>
      </form>
    </section>
  );

  return (
    <div className="space-y-10">
      {!createOnly && household ? (
        <>
          <section>
            <h2 className="font-[family-name:var(--font-display)] text-lg text-ink">Members</h2>
            {roster ? (
              <ul className="mt-4 divide-y divide-line">
                {roster.items.map((m) => (
                  <li
                    key={m.userId}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                  >
                    <span className="text-ink">{memberLabel(m, meId)}</span>
                    <button
                      type="button"
                      className="text-sm text-danger"
                      onClick={() => openExit(m)}
                    >
                      {m.userId === meId ? "Leave" : "Remove"}
                    </button>
                  </li>
                ))}
                {roster.pendingInvites.map((p) => (
                  <li key={p.id} className="py-3 text-sm text-muted">
                    {p.inviteeLabel ?? p.inviteeEmail ?? "Invited member"} · pending
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="mt-3 flex flex-col gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <label className="block grow">
                  <span className="text-xs font-medium text-muted">Invite by email</span>
                  <input
                    className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
                    placeholder="name@example.com"
                    value={inviteEmail}
                    onChange={(e) => {
                      setInviteEmail(e.target.value);
                      if (e.target.value) setInviteUserId("");
                    }}
                    aria-label={`Invite email for ${household.name}`}
                  />
                </label>
                <button
                  type="button"
                  className="rounded-soft bg-accent px-4 py-2 text-sm font-medium text-white"
                  onClick={() => void invite()}
                >
                  Invite
                </button>
              </div>
              <label className="block grow">
                <span className="text-xs font-medium text-muted">
                  Or invite by user id (for accounts without email)
                </span>
                <input
                  className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
                  placeholder="user id"
                  value={inviteUserId}
                  onChange={(e) => {
                    setInviteUserId(e.target.value);
                    if (e.target.value) setInviteEmail("");
                  }}
                  aria-label={`Invite user id for ${household.name}`}
                />
              </label>
            </div>
          </section>

          {draft.length > 0 ? (
            <section>
              <h2 className="font-[family-name:var(--font-display)] text-lg text-ink">
                How expenses are split
              </h2>
              <div className="mt-2">
                <SplitOverrideEditor shares={draft} onChange={setDraft} title={null} />
              </div>
              <button
                type="button"
                className="mt-3 rounded-soft bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                disabled={saving}
                onClick={() => void saveSplit()}
              >
                {saving ? "Saving…" : "Save default split"}
              </button>
              {pastSplits.length > 0 ? (
                <div className="mt-4">
                  <button
                    type="button"
                    className="text-sm text-accent hover:underline"
                    onClick={() => setShowSplitHistory((open) => !open)}
                    aria-expanded={showSplitHistory}
                  >
                    {showSplitHistory ? "Hide previous splits" : "Previous splits"}
                  </button>
                  {showSplitHistory ? (
                    <ul className="mt-2 space-y-2 text-xs text-muted">
                      {pastSplits.map((v) => (
                        <li key={v.id}>
                          {new Date(v.effectiveFrom).toLocaleDateString()} →{" "}
                          {new Date(v.effectiveTo!).toLocaleDateString()}:{" "}
                          {v.shares
                            .map((s) => `${s.label ?? "Member"} ${formatSharePercent(s.shareBps)}`)
                            .join(" · ")}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </section>
          ) : null}
        </>
      ) : null}

      {createForm}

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
