import { requireHouseholdMember } from "@/src/server/auth/guards";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError, ServiceError } from "@/src/server/api/errors";
import { YearMonthSchema } from "@/src/lib/schemas";
import { getHouseholdCashflowOverview } from "@/src/server/services/household-cashflow-service";

type Params = { params: Promise<{ householdId: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    const { householdId } = await params;
    const { user } = await requireHouseholdMember(householdId);
    const url = new URL(request.url);
    const yearMonthRaw = url.searchParams.get("yearMonth");
    if (!yearMonthRaw) {
      throw new ServiceError("validation_error", "yearMonth is required");
    }
    const yearMonth = YearMonthSchema.parse(yearMonthRaw);
    const overview = await getHouseholdCashflowOverview(user.id, householdId, yearMonth);
    return jsonOk(overview);
  } catch (err) {
    return handleRouteError(err);
  }
}
