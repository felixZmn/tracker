import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/src/server/auth/session";
import { YearMonthSchema } from "@/src/lib/schemas";
import { currentUtcYearMonth } from "@/src/server/api/serialize";
import { prisma } from "@/src/server/db/prisma";
import {
  listHouseholdsForUser,
  touchLastUsedHousehold,
} from "@/src/server/services/household-service";
import { MonthSwitcher } from "@/src/components/MonthSwitcher";
import { HouseholdDashboardView } from "@/src/components/HouseholdDashboardView";
import { HouseholdSwitcher } from "@/src/components/HouseholdSwitcher";
import { PendingInvites } from "@/src/components/PendingInvites";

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
  const yearMonth = parsed && parsed.success ? parsed.data : currentUtcYearMonth();

  const membership = await prisma.householdMembership.findFirst({
    where: { householdId, userId: user.id, status: "active" },
    include: { household: true },
  });
  if (!membership) {
    notFound();
  }

  await touchLastUsedHousehold(user.id, householdId);
  const households = await listHouseholdsForUser(user.id);

  const basePath = `/households/${householdId}/dashboard`;

  return (
    <div>
      <p className="mb-4 text-sm text-muted">
        <Link href="/households" className="text-accent hover:underline">
          Households
        </Link>{" "}
        / {membership.household.name}
      </p>

      <PendingInvites />

      <div className="mb-8 mt-4 flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <HouseholdSwitcher
            households={households.map((h) => ({ id: h.id, name: h.name }))}
            currentId={householdId}
            yearMonth={yearMonth}
          />
          <MonthSwitcher yearMonth={yearMonth} basePath={basePath} />
        </div>
        <div className="flex items-center gap-4">
          <Link
            href={`/households/${householdId}/settings`}
            className="text-sm text-accent hover:underline"
          >
            Settings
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
        viewerUserId={user.id}
      />
    </div>
  );
}
