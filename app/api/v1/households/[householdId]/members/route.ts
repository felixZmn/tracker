import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { listHouseholdRoster } from "@/src/server/services/household-service";

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ householdId: string }> },
) {
  try {
    const user = await requireUser();
    const { householdId } = await ctx.params;
    const roster = await listHouseholdRoster(user.id, householdId);
    return jsonOk({
      items: roster.items,
      pendingInvites: roster.pendingInvites.map((p) => ({
        id: p.id,
        inviteeEmail: p.inviteeEmail,
        expiresAt: p.expiresAt?.toISOString() ?? null,
      })),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
