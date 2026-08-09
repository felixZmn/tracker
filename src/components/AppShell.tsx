"use client";

import Link from "next/link";
import { useCallback, useState, type ReactNode } from "react";
import { ProfileMenu } from "@/src/components/ProfileMenu";
import { PrimaryNavMenu } from "@/src/components/PrimaryNavMenu";
import { PRIMARY_NAV_ITEMS } from "@/src/components/primary-nav";
import { AddTransactionDialog } from "@/src/components/AddTransactionDialog";

type AppShellProps = {
  children: ReactNode;
  displayName?: string | null;
  email?: string | null;
};

export function AppShell({ children, displayName, email }: AppShellProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [primaryNavOpen, setPrimaryNavOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const onPrimaryNavOpenChange = useCallback((open: boolean) => {
    setPrimaryNavOpen(open);
    if (open) setProfileOpen(false);
  }, []);

  const onProfileOpenChange = useCallback((open: boolean) => {
    setProfileOpen(open);
    if (open) setPrimaryNavOpen(false);
  }, []);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line/80 bg-canvas/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3 sm:gap-6">
            <PrimaryNavMenu
              open={primaryNavOpen}
              onOpenChange={onPrimaryNavOpenChange}
            />
            <Link
              href="/dashboard"
              className="font-[family-name:var(--font-display)] text-xl tracking-tight text-ink"
            >
              Tracker
            </Link>
            <nav
              className="hidden items-center gap-1 sm:flex"
              aria-label="Primary"
            >
              {PRIMARY_NAV_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded-soft px-3 py-1.5 text-sm text-muted transition hover:text-ink"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              aria-label="Add transaction"
              className="rounded-soft bg-accent px-3 py-2 text-sm font-medium text-white shadow-sm transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-3.5"
            >
              <span className="sm:hidden">Add</span>
              <span className="hidden sm:inline">Add transaction</span>
            </button>
            <ProfileMenu
              displayName={displayName}
              email={email}
              open={profileOpen}
              onOpenChange={onProfileOpenChange}
            />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        {children}
      </main>
      <AddTransactionDialog open={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  );
}
