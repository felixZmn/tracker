import Link from "next/link";
import { requireUser } from "@/src/server/auth/session";
import { listAccounts } from "@/src/server/services/account-service";
import { listCategories } from "@/src/server/services/category-service";
import {
  listRecurringDefinitions,
} from "@/src/server/services/recurring-service";
import {
  serializeAccount,
  serializeCategory,
  serializeRecurring,
} from "@/src/server/api/serialize";
import { RecurringSettings } from "@/src/components/RecurringSettings";
import type { ApiRecurringDefinition } from "@/src/lib/api-client";

async function listRecurringSafe(userId: string): Promise<ApiRecurringDefinition[]> {
  try {
    const items = await listRecurringDefinitions(userId);
    return items.map((definition) =>
      serializeRecurring(definition, {
        owner: definition.user,
        recordedBy: definition.createdBy,
        lastUpdatedBy: definition.updatedBy,
      }),
    ) as ApiRecurringDefinition[];
  } catch {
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
