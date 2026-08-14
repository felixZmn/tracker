import { requireUser } from "@/src/server/auth/session";
import { jsonNoContent } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { MemberExitRequestSchema } from "@/src/lib/schemas";
import { removeHouseholdMember } from "@/src/server/services/membership-service";

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ householdId: string; userId: string }> },
) {
  try {
    const user = await requireUser();
    const { householdId, userId } = await ctx.params;
    const text = await request.text();
    let shares: { userId: string; shareBps: number }[] | undefined;
    if (text.trim()) {
      const body = MemberExitRequestSchema.parse(JSON.parse(text));
      shares = body.shares?.map((s) => ({ userId: s.userId, shareBps: s.shareBps }));
    }
    await removeHouseholdMember(user.id, householdId, userId, shares);
    return jsonNoContent();
  } catch (err) {
    return handleRouteError(err);
  }
}
