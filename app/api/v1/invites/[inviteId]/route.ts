import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { ServiceError } from "@/src/server/api/service-error";
import { prisma } from "@/src/server/db/prisma";
import { equalShares } from "@/src/server/services/invite-service";

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ inviteId: string }> },
) {
  try {
    const user = await requireUser();
    const { inviteId } = await ctx.params;
    const invite = await prisma.householdInvite.findUnique({
      where: { id: inviteId },
      include: { household: true },
    });
    if (!invite || invite.inviteeUserId !== user.id) {
      throw new ServiceError("not_found", "Invite not found");
    }
    const members = await prisma.householdMembership.findMany({
      where: { householdId: invite.householdId, status: "active" },
    });
    const userIds = [...members.map((m) => m.userId), user.id];
    return jsonOk({
      id: invite.id,
      status: invite.status,
      householdId: invite.householdId,
      household: {
        name: invite.household.name,
        currency: invite.household.currency,
      },
      suggestedShares: equalShares(userIds),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
