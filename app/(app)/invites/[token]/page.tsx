"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch } from "@/src/lib/api-client";
import { SplitOverrideEditor } from "@/src/components/SplitOverrideEditor";

type InviteDetail = {
  id: string;
  householdId: string;
  inviteeEmail: string | null;
  status: string;
  expiresAt: string;
  household: { name: string; currency: string };
  suggestedShares?: { userId: string; shareBps: number; label?: string }[];
};

export default function InviteAcceptPage({ params }: { params: Promise<{ token: string }> }) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [invite, setInvite] = useState<InviteDetail | null>(null);
  const [shares, setShares] = useState<{ userId: string; shareBps: number; label?: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    void params.then((p) => setToken(p.token));
  }, [params]);

  useEffect(() => {
    if (!token) return;
    void (async () => {
      try {
        const detail = await apiFetch<InviteDetail>(`/api/v1/invites/token/${token}`);
        setInvite(detail);
        setShares(detail.suggestedShares ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Invite not found or expired");
      }
    })();
  }, [token]);

  function onAccept() {
    if (!token || !invite) return;
    setError(null);
    startTransition(async () => {
      try {
        await apiFetch(`/api/v1/invites/token/${token}/accept`, {
          method: "POST",
          body: JSON.stringify({ shares }),
        });
        router.push(`/households/${invite.householdId}/dashboard`);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not accept invite");
      }
    });
  }

  if (!token) {
    return <p className="text-sm text-muted">Loading…</p>;
  }

  if (error && !invite) {
    return (
      <div className="max-w-md rounded-soft border border-line bg-surface p-6 shadow-soft">
        <h1 className="font-[family-name:var(--font-display)] text-xl text-ink">
          Invite unavailable
        </h1>
        <p className="mt-2 text-sm text-muted">{error}</p>
        <Link href="/households" className="mt-4 inline-block text-sm text-accent hover:underline">
          Back to households
        </Link>
      </div>
    );
  }

  if (!invite) {
    return <p className="text-sm text-muted">Loading invite…</p>;
  }

  const shareTotal = shares.reduce((sum, s) => sum + s.shareBps, 0);

  return (
    <div className="max-w-lg rounded-soft border border-line bg-surface p-6 shadow-soft sm:p-8">
      <h1 className="font-[family-name:var(--font-display)] text-2xl tracking-tight text-ink">
        Join {invite.household?.name ?? "household"}
      </h1>
      <p className="mt-2 text-sm text-muted">
        Household currency is {invite.household?.currency ?? "unknown"}. This invite expires{" "}
        {new Date(invite.expiresAt).toLocaleString()}.
      </p>

      {shares.length > 0 ? (
        <div className="mt-6">
          <SplitOverrideEditor shares={shares} onChange={setShares} />
        </div>
      ) : null}

      {error ? (
        <p className="mt-4 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={pending || (shares.length > 0 && shareTotal !== 10000)}
          onClick={onAccept}
          className="rounded-soft bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending ? "Joining…" : "Accept invite"}
        </button>
        <Link
          href="/households"
          className="rounded-soft px-4 py-2 text-sm text-muted hover:bg-black/[0.04]"
        >
          Cancel
        </Link>
      </div>
    </div>
  );
}
