"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ProfileMenu } from "@/src/components/ProfileMenu";
import { AddTransactionDialog } from "@/src/components/AddTransactionDialog";

type AppShellProps = {
  children: ReactNode;
  displayName?: string | null;
  email?: string | null;
};

export function AppShell({ children, displayName, email }: AppShellProps) {
  const [addOpen, setAddOpen] = useState(false);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line/80 bg-canvas/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              className="font-[family-name:var(--font-display)] text-xl tracking-tight text-ink"
            >
              Tracker
            </Link>
            <nav className="hidden items-center gap-1 sm:flex" aria-label="Primary">
              <Link
                href="/dashboard"
                className="rounded-soft px-3 py-1.5 text-sm text-muted transition hover:text-ink"
              >
                Dashboard
              </Link>
              <Link
                href="/households"
                className="rounded-soft px-3 py-1.5 text-sm text-muted transition hover:text-ink"
              >
                Households
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="rounded-soft bg-accent px-3.5 py-2 text-sm font-medium text-white shadow-sm transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Add transaction
            </button>
            <ProfileMenu displayName={displayName} email={email} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <AddTransactionDialog open={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  );
}
