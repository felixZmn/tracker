"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { signOut } from "next-auth/react";
import Link from "next/link";

type ProfileMenuProps = {
  displayName?: string | null;
  email?: string | null;
};

export function ProfileMenu({ displayName, email }: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const label = displayName || email || "Profile";

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    function onClick(e: MouseEvent) {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        buttonRef.current &&
        !buttonRef.current.contains(target)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        className="inline-flex items-center gap-2 rounded-soft px-3 py-2 text-sm text-ink transition hover:bg-black/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/10 text-xs font-medium text-accent">
          {label.slice(0, 1).toUpperCase()}
        </span>
        <span className="hidden max-w-[10rem] truncate sm:inline">{label}</span>
      </button>
      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          className="absolute right-0 z-40 mt-2 w-52 overflow-hidden rounded-soft border border-line bg-surface shadow-soft"
        >
          <div className="border-b border-line px-3 py-2">
            <p className="truncate text-sm font-medium text-ink">{label}</p>
            {email ? (
              <p className="truncate text-xs text-muted">{email}</p>
            ) : null}
          </div>
          <Link
            role="menuitem"
            href="/settings"
            className="block px-3 py-2.5 text-sm text-ink hover:bg-black/[0.04]"
            onClick={() => setOpen(false)}
          >
            Settings
          </Link>
          <button
            role="menuitem"
            type="button"
            disabled={pending}
            className="block w-full px-3 py-2.5 text-left text-sm text-danger hover:bg-black/[0.04] disabled:opacity-60"
            onClick={() => {
              startTransition(async () => {
                await signOut({ callbackUrl: "/sign-in" });
              });
            }}
          >
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}
