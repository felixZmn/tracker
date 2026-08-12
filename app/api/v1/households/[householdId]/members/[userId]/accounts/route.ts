import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { assertActiveCoMembers } from "@/src/server/services/household-proxy-authz";
import { prisma } from "@/src/server/db/prisma";

type Params = { params: Promise<{ householdId: string; userId: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const sessionUser = await requireUser();
    const { householdId, userId: memberUserId } = await params;
    await assertActiveCoMembers(sessionUser.id, memberUserId, householdId);

    const items = await prisma.account.findMany({
      where: { userId: memberUserId, archivedAt: null },
      select: { id: true, name: true, currency: true },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    });
    return jsonOk({ items });
  } catch (err) {
    return handleRouteError(err);
  }
}
