import { z } from "zod";
import { requireHouseholdMember } from "@/src/server/auth/guards";
import { jsonCreated } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { createInvite } from "@/src/server/services/invite-service";

const BodySchema = z
  .object({
    email: z.email().optional(),
    inviteeUserId: z.string().min(1).optional(),
  })
  .refine((b) => Boolean(b.email) !== Boolean(b.inviteeUserId), {
    message: "Provide exactly one of email or inviteeUserId",
  });

export async function POST(
  request: Request,
  ctx: { params: Promise<{ householdId: string }> },
) {
  try {
    const { householdId } = await ctx.params;
    const { user } = await requireHouseholdMember(householdId);
    const body = BodySchema.parse(await request.json());
    const invite = body.inviteeUserId
      ? await createInvite(user.id, householdId, { inviteeUserId: body.inviteeUserId })
      : await createInvite(user.id, householdId, { email: body.email! });
    return jsonCreated(invite);
  } catch (err) {
    return handleRouteError(err);
  }
}
