import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { declineInvite } from "@/src/server/services/invite-service";

export async function POST(
  _request: Request,
  ctx: { params: Promise<{ inviteId: string }> },
) {
  try {
    const user = await requireUser();
    const { inviteId } = await ctx.params;
    const invite = await declineInvite(user.id, inviteId);
    return jsonOk({ id: invite.id, status: invite.status });
  } catch (err) {
    return handleRouteError(err);
  }
}
