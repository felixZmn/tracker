import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/src/server/auth/session";
import { YearMonthSchema } from "@/src/lib/schemas";
import { currentUtcYearMonth } from "@/src/server/api/serialize";
import { prisma } from "@/src/server/db/prisma";
import { MonthSwitcher } from "@/src/components/MonthSwitcher";
import { SettlementPanel } from "@/src/components/SettlementPanel";
import { touchLastUsedHousehold } from "@/src/server/services/household-service";

type SearchParams = Promise<{ month?: string }>;
type PageParams = Promise<{ householdId: string }>;

export default async function SettlePage({
  params,
  searchParams,
}: {
  params: PageParams;
  searchParams: SearchParams;
}) {
  const user = await requireUser();
  const { householdId } = await params;
  const sp = await searchParams;
  const parsed = sp.month ? YearMonthSchema.safeParse(sp.month) : null;
  const yearMonth = parsed && parsed.success ? parsed.data : currentUtcYearMonth();

  const membership = await prisma.householdMembership.findFirst({
    where: { householdId, userId: user.id, status: "active" },
    include: { household: true },
  });
  if (!membership) {
    notFound();
  }

  await touchLastUsedHousehold(user.id, householdId);

  const basePath = `/households/${householdId}/settle`;

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">
        <Link
          href={`/households/${householdId}/dashboard?month=${yearMonth}`}
          className="text-accent hover:underline"
        >
          {membership.household.name}
        </Link>
      </p>
      <header className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-tight text-ink">
            Settle household
          </h1>
          <p className="mt-1 text-sm text-muted">
            Settling records the listed payments on each member&apos;s default account for that UTC
            month.
          </p>
        </div>
        <MonthSwitcher yearMonth={yearMonth} basePath={basePath} />
      </header>
      <SettlementPanel householdId={householdId} yearMonth={yearMonth} viewerUserId={user.id} />
    </div>
  );
}
