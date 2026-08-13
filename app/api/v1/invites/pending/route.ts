import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { listPendingInviteDetailsForUser } from "@/src/server/services/invite-service";

export async function GET() {
  try {
    const user = await requireUser();
    const items = await listPendingInviteDetailsForUser(user.id);
    return jsonOk({ items });
  } catch (err) {
    return handleRouteError(err);
  }
}
