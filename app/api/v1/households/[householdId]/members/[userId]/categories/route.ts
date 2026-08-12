import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { serializeCategory } from "@/src/server/api/serialize";
import { assertActiveCoMembers } from "@/src/server/services/household-proxy-authz";
import { prisma } from "@/src/server/db/prisma";

type Params = { params: Promise<{ householdId: string; userId: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const sessionUser = await requireUser();
    const { householdId, userId: memberUserId } = await params;
    await assertActiveCoMembers(sessionUser.id, memberUserId, householdId);

    const items = await prisma.category.findMany({
      where: { userId: memberUserId, archivedAt: null, kind: "expense" },
      select: { id: true, name: true, kind: true },
      orderBy: { name: "asc" },
    });
    return jsonOk({
      items: items.map((c) => serializeCategory(c as Parameters<typeof serializeCategory>[0])),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
