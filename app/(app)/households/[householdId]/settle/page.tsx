import { SettlementPanel } from "@/src/components/SettlementPanel";

export default async function SettlePage({
  params,
}: {
  params: Promise<{ householdId: string }>;
}) {
  const { householdId } = await params;
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-tight text-ink">
          Settle household
        </h1>
        <p className="mt-1 text-sm text-muted">
          Pairwise obligations post to each member&apos;s default account.
        </p>
      </header>
      <SettlementPanel householdId={householdId} />
    </div>
  );
}
