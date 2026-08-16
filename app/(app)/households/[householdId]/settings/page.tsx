import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/src/server/auth/session";
import { prisma } from "@/src/server/db/prisma";
import { touchLastUsedHousehold } from "@/src/server/services/household-service";
import { HouseholdPanel } from "@/src/components/HouseholdPanel";

type PageParams = Promise<{ householdId: string }>;

export default async function HouseholdSettingsPage({ params }: { params: PageParams }) {
  const user = await requireUser();
  const { householdId } = await params;

  const membership = await prisma.householdMembership.findFirst({
    where: { householdId, userId: user.id, status: "active" },
    include: { household: true },
  });
  if (!membership) {
    notFound();
  }

  await touchLastUsedHousehold(user.id, householdId);

  return (
    <div className="space-y-6">
      <p className="text-sm">
        <Link href={`/households/${householdId}/dashboard`} className="text-accent hover:underline">
          ← {membership.household.name}
        </Link>
      </p>
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-tight text-ink">
          Household settings
        </h1>
      </header>
      <HouseholdPanel householdId={householdId} />
    </div>
  );
}
