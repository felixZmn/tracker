import Link from "next/link";
import { requireUser } from "@/src/server/auth/session";
import { listAccounts } from "@/src/server/services/account-service";
import { listCategories } from "@/src/server/services/category-service";
import { serializeAccount, serializeCategory } from "@/src/server/api/serialize";
import { RecurringSettings } from "@/src/components/RecurringSettings";
import type { ApiRecurringDefinition } from "@/src/lib/api-client";

async function listRecurringSafe(userId: string): Promise<ApiRecurringDefinition[]> {
  try {
    const { headers } = await import("next/headers");
    const h = await headers();
    const host = h.get("host");
    const proto = h.get("x-forwarded-proto") ?? "http";
    if (!host) return [];
    const res = await fetch(`${proto}://${host}/api/v1/recurring`, {
      headers: { cookie: h.get("cookie") ?? "" },
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { items: ApiRecurringDefinition[] };
    return data.items;
  } catch {
    void userId;
    return [];
  }
}

export default async function RecurringSettingsPage() {
  const user = await requireUser();
  const [accounts, categories, recurring] = await Promise.all([
    listAccounts(user.id),
    listCategories(user.id),
    listRecurringSafe(user.id),
  ]);

  return (
    <div className="max-w-xl">
      <p className="mb-4 text-sm text-muted">
        <Link href="/settings" className="text-accent hover:underline">
          Settings
        </Link>{" "}
        / Recurring
      </p>
      <h1 className="mb-6 font-[family-name:var(--font-display)] text-3xl tracking-tight text-ink">
        Recurring transactions
      </h1>
      <RecurringSettings
        initialItems={recurring}
        accounts={accounts.map(serializeAccount)}
        categories={categories.map(serializeCategory)}
      />
    </div>
  );
}
