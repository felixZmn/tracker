import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/src/server/auth/session";
import { YearMonthSchema } from "@/src/lib/schemas";
import { currentUtcYearMonth } from "@/src/server/api/serialize";
import { prisma } from "@/src/server/db/prisma";
import { MonthSwitcher } from "@/src/components/MonthSwitcher";
import { HouseholdDashboardView } from "@/src/components/HouseholdDashboardView";

type SearchParams = Promise<{ month?: string }>;
type PageParams = Promise<{ householdId: string }>;

export default async function HouseholdDashboardPage({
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
  const yearMonth =
    parsed && parsed.success ? parsed.data : currentUtcYearMonth();

  const membership = await prisma.householdMembership.findFirst({
    where: { householdId, userId: user.id, status: "active" },
    include: { household: true },
  });
  if (!membership) {
    notFound();
  }

  const basePath = `/households/${householdId}/dashboard`;

  return (
    <div>
      <p className="mb-4 text-sm text-muted">
        <Link href="/households" className="text-accent hover:underline">
          Households
        </Link>{" "}
        / {membership.household.name}
      </p>

      <div className="mb-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <MonthSwitcher yearMonth={yearMonth} basePath={basePath} />
        <div className="flex items-center gap-4">
          <Link
            href={`/households#household-${householdId}`}
            className="text-sm text-accent hover:underline"
          >
            Members
          </Link>
          <Link
            href={`/households/${householdId}/settle?month=${yearMonth}`}
            className="text-sm text-accent hover:underline"
          >
            Settle month
          </Link>
        </div>
      </div>

      <HouseholdDashboardView
        householdId={householdId}
        householdName={membership.household.name}
        yearMonth={yearMonth}
      />
    </div>
  );
}
