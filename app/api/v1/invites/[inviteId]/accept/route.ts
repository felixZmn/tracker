import { z } from "zod";
import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { acceptInvite } from "@/src/server/services/invite-service";

const BodySchema = z.object({
  shares: z.array(
    z.object({
      userId: z.string().min(1),
      shareBps: z.number().int().min(0).max(10000),
    }),
  ),
});

export async function POST(
  request: Request,
  ctx: { params: Promise<{ inviteId: string }> },
) {
  try {
    const user = await requireUser();
    const { inviteId } = await ctx.params;
    const body = BodySchema.parse(await request.json());
    const result = await acceptInvite(user.id, inviteId, body.shares);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
