import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { getSettlement } from "@/src/server/services/settlement-service";

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ householdId: string; yearMonth: string }> },
) {
  try {
    const user = await requireUser();
    const { householdId, yearMonth } = await ctx.params;
    const settlement = await getSettlement(user.id, householdId, yearMonth);
    return jsonOk(settlement);
  } catch (err) {
    return handleRouteError(err);
  }
}
