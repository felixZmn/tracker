import { z } from "zod";
import { requireUser } from "@/src/server/auth/session";
import { jsonCreated } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { createInvite } from "@/src/server/services/invite-service";

const BodySchema = z.object({
  email: z.string().email(),
});

export async function POST(
  request: Request,
  ctx: { params: Promise<{ householdId: string }> },
) {
  try {
    const user = await requireUser();
    const { householdId } = await ctx.params;
    const body = BodySchema.parse(await request.json());
    const invite = await createInvite(user.id, householdId, body.email);
    return jsonCreated({
      id: invite.id,
      householdId: invite.householdId,
      inviteeUserId: invite.inviteeUserId,
      status: invite.status,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
