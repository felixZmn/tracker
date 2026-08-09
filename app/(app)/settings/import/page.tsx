import Link from "next/link";
import { requireUser } from "@/src/server/auth/session";
import { listHouseholdsForUser } from "@/src/server/services/household-service";
import { CsvImportPanel } from "@/src/components/CsvImportPanel";

export default async function ImportSettingsPage() {
  const user = await requireUser();
  const households = await listHouseholdsForUser(user.id);

  return (
    <div className="max-w-3xl">
      <p className="mb-4 text-sm text-muted">
        <Link href="/settings" className="text-accent hover:underline">
          Settings
        </Link>{" "}
        / Import
      </p>
      <h1 className="mb-6 font-[family-name:var(--font-display)] text-3xl tracking-tight text-ink">
        Import
      </h1>
      <CsvImportPanel
        currency={user.currency ?? "EUR"}
        households={households.map((h) => ({ id: h.id, name: h.name }))}
      />
    </div>
  );
}
