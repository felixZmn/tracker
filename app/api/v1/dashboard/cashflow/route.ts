import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError, ServiceError } from "@/src/server/api/errors";
import { YearMonthSchema } from "@/src/lib/schemas";
import { getCashflowOverview } from "@/src/server/services/cashflow-service";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const yearMonthRaw = url.searchParams.get("yearMonth");
    if (!yearMonthRaw) {
      throw new ServiceError("validation_error", "yearMonth is required");
    }
    const yearMonth = YearMonthSchema.parse(yearMonthRaw);
    const overview = await getCashflowOverview(user.id, yearMonth);
    return jsonOk(overview);
  } catch (err) {
    return handleRouteError(err);
  }
}
