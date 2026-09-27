import { requireHouseholdMember } from "@/src/server/auth/guards";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError, ServiceError } from "@/src/server/api/errors";
import { serializeTransaction } from "@/src/server/api/serialize";
import { YearMonthSchema } from "@/src/lib/schemas";
import { listHouseholdTransactions } from "@/src/server/services/household-cashflow-service";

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
    const items = await listHouseholdTransactions(user.id, householdId, yearMonth);
    return jsonOk({
      yearMonth,
      items: items.map((tx) =>
        serializeTransaction(tx, {
          owner: tx.user,
          recordedBy: tx.createdBy,
          lastUpdatedBy: tx.updatedBy,
        }),
      ),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
