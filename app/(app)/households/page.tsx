import { redirect } from "next/navigation";
import { requireUser } from "@/src/server/auth/session";
import { YearMonthSchema } from "@/src/lib/schemas";
import { prisma } from "@/src/server/db/prisma";
import { resolvePrimaryHousehold } from "@/src/lib/household-nav";
import { HouseholdPanel } from "@/src/components/HouseholdPanel";
import { PendingInvites } from "@/src/components/PendingInvites";

type SearchParams = Promise<{ month?: string }>;

export default async function HouseholdsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const sp = await searchParams;
  const parsed = sp.month ? YearMonthSchema.safeParse(sp.month) : null;
  const month = parsed && parsed.success ? parsed.data : null;

  const [memberships, dbUser] = await Promise.all([
    prisma.householdMembership.findMany({
      where: { userId: user.id, status: "active" },
      select: { householdId: true },
    }),
    prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { lastUsedHouseholdId: true },
    }),
  ]);

  const primaryId = resolvePrimaryHousehold({
    lastUsedId: dbUser.lastUsedHouseholdId,
    membershipIds: memberships.map((m) => m.householdId),
  });

  if (primaryId) {
    const query = month ? `?month=${month}` : "";
    redirect(`/households/${primaryId}/dashboard${query}`);
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-tight text-ink">
          Households
        </h1>
        <p className="mt-1 text-sm text-muted">
          Create a household to share expenses, or accept an invite.
        </p>
      </header>
      <PendingInvites />
      <HouseholdPanel createOnly />
    </div>
  );
}
