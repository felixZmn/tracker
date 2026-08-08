import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { runDueRecurring } from "@/src/server/services/recurring-service";

export async function POST() {
  try {
    const user = await requireUser();
    const result = await runDueRecurring(user.id);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
