import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError, ServiceError } from "@/src/server/api/errors";
import { YearMonthSchema } from "@/src/lib/schemas";
import {
  getPersonalCategoryTrends,
  serializeCategoryTrendOverview,
} from "@/src/server/services/trend-service";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const endMonthRaw = url.searchParams.get("endMonth");
    if (!endMonthRaw) {
      throw new ServiceError("validation_error", "endMonth is required");
    }
    const endMonth = YearMonthSchema.parse(endMonthRaw);
    const monthsRaw = url.searchParams.get("months");
    const months = monthsRaw ? Number(monthsRaw) : 6;
    if (!Number.isInteger(months) || months < 1 || months > 24) {
      throw new ServiceError("validation_error", "months must be 1–24");
    }
    const overview = await getPersonalCategoryTrends(user.id, endMonth, months);
    return jsonOk(serializeCategoryTrendOverview(overview));
  } catch (err) {
    return handleRouteError(err);
  }
}
