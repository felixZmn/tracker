import Link from "next/link";

export default function SettingsPage() {
  return (
    <div className="max-w-xl">
      <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-tight text-ink">
        Settings
      </h1>
      <p className="mt-2 text-sm text-muted">
        Manage currency, accounts, and categories from your profile.
      </p>
      <ul className="mt-8 space-y-3">
        <li>
          <Link
            href="/settings/accounts"
            className="block rounded-soft border border-line bg-surface px-4 py-4 transition hover:border-accent/30"
          >
            <span className="font-medium text-ink">Accounts &amp; currency</span>
            <p className="mt-1 text-sm text-muted">
              Set currency, create accounts, choose the default settlement account.
            </p>
          </Link>
        </li>
        <li>
          <Link
            href="/settings/categories"
            className="block rounded-soft border border-line bg-surface px-4 py-4 transition hover:border-accent/30"
          >
            <span className="font-medium text-ink">Categories</span>
            <p className="mt-1 text-sm text-muted">
              Income and expense categories for your transactions.
            </p>
          </Link>
        </li>
        <li>
          <Link
            href="/settings/recurring"
            className="block rounded-soft border border-line bg-surface px-4 py-4 transition hover:border-accent/30"
          >
            <span className="font-medium text-ink">Recurring transactions</span>
            <p className="mt-1 text-sm text-muted">
              Monthly income and expenses posted automatically on a calendar day.
            </p>
          </Link>
        </li>
        <li>
          <Link
            href="/settings/import"
            className="block rounded-soft border border-line bg-surface px-4 py-4 transition hover:border-accent/30"
          >
            <span className="font-medium text-ink">CSV import</span>
            <p className="mt-1 text-sm text-muted">
              Preview and import German export rows into your ledger.
            </p>
          </Link>
        </li>
      </ul>
    </div>
  );
}
