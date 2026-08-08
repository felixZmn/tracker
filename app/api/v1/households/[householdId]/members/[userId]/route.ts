import { requireUser } from "@/src/server/auth/session";
import { jsonNoContent } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { removeHouseholdMember } from "@/src/server/services/membership-service";

export async function DELETE(
  _request: Request,
  ctx: { params: Promise<{ householdId: string; userId: string }> },
) {
  try {
    const user = await requireUser();
    const { householdId, userId } = await ctx.params;
    await removeHouseholdMember(user.id, householdId, userId);
    return jsonNoContent();
  } catch (err) {
    return handleRouteError(err);
  }
}
