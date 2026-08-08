import { z } from "zod";
import { requireHouseholdMember } from "@/src/server/auth/guards";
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
    const { householdId } = await ctx.params;
    const { user } = await requireHouseholdMember(householdId);
    const body = BodySchema.parse(await request.json());
    const invite = await createInvite(user.id, householdId, body.email);
    return jsonCreated(invite);
  } catch (err) {
    return handleRouteError(err);
  }
}
