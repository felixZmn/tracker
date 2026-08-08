import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import {
  getBalancesOverview,
  serializeBalancesOverview,
} from "@/src/server/services/balance-service";

export async function GET() {
  try {
    const user = await requireUser();
    const overview = await getBalancesOverview(user.id);
    return jsonOk(serializeBalancesOverview(overview));
  } catch (err) {
    return handleRouteError(err);
  }
}
