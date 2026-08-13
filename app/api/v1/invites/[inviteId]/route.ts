import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { getInviteDetailForUser } from "@/src/server/services/invite-service";

export async function GET(_request: Request, ctx: { params: Promise<{ inviteId: string }> }) {
  try {
    const user = await requireUser();
    const { inviteId } = await ctx.params;
    const invite = await getInviteDetailForUser(user.id, inviteId);
    return jsonOk(invite);
  } catch (err) {
    return handleRouteError(err);
  }
}
