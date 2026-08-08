import { HouseholdPanel } from "@/src/components/HouseholdPanel";
import { PendingInvites } from "@/src/components/PendingInvites";

export default function HouseholdsPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-tight text-ink">
          Households
        </h1>
        <p className="mt-1 text-sm text-muted">
          Shared pools with historized split ratios and month-end settlement.
        </p>
      </header>
      <PendingInvites />
      <HouseholdPanel />
    </div>
  );
}
