import Link from "next/link";
import { requireUser } from "@/src/server/auth/session";
import { listAccounts } from "@/src/server/services/account-service";
import { serializeAccount } from "@/src/server/api/serialize";
import { AccountSettings } from "@/src/components/AccountSettings";

export default async function AccountsSettingsPage() {
  const user = await requireUser();
  const accounts = await listAccounts(user.id);

  return (
    <div className="max-w-xl">
      <p className="mb-4 text-sm text-muted">
        <Link href="/settings" className="text-accent hover:underline">
          Settings
        </Link>{" "}
        / Accounts
      </p>
      <h1 className="mb-6 font-[family-name:var(--font-display)] text-3xl tracking-tight text-ink">
        Accounts &amp; currency
      </h1>
      <AccountSettings
        initialAccounts={accounts.map(serializeAccount)}
        currency={user.currency}
        currencyLocked={user.currencyLocked}
      />
    </div>
  );
}
