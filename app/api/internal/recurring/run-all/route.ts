import { jsonOk } from "@/src/server/api/http";
import {
  requireSchedulerBearer,
  schedulerAuthErrorResponse,
  SchedulerAuthError,
} from "@/src/server/auth/scheduler-auth";
import { runAllDueRecurring } from "@/src/server/services/recurring-service";

export async function POST(request: Request) {
  try {
    requireSchedulerBearer(request);
    const result = await runAllDueRecurring();
    return jsonOk(result);
  } catch (err) {
    if (err instanceof SchedulerAuthError) {
      return schedulerAuthErrorResponse(err);
    }
    throw err;
  }
}
