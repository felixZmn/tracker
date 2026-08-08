import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { listPendingInvitesForUser, serializeInvite } from "@/src/server/services/invite-service";

export async function GET() {
  try {
    const user = await requireUser();
    const items = await listPendingInvitesForUser(user.id);
    return jsonOk({
      items: items.map((i) => ({
        ...serializeInvite(i),
        household: {
          name: i.household.name,
          currency: i.household.currency,
        },
      })),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
