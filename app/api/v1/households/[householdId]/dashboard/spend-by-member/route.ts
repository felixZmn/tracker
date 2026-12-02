import { requireHouseholdMember } from "@/src/server/auth/guards";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError, ServiceError } from "@/src/server/api/errors";
import { moneyToString } from "@/src/server/api/serialize";
import { YearMonthSchema } from "@/src/lib/schemas";
import { getHouseholdSpendByMember } from "@/src/server/services/household-cashflow-service";

type Params = { params: Promise<{ householdId: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    const { householdId } = await params;
    const { user } = await requireHouseholdMember(householdId);
    const url = new URL(request.url);
    const yearMonth = YearMonthSchema.safeParse(url.searchParams.get("yearMonth"));
    if (!yearMonth.success) {
      throw new ServiceError("validation_error", "yearMonth must be YYYY-MM");
    }
    const data = await getHouseholdSpendByMember(user.id, householdId, yearMonth.data);
    return jsonOk({
      yearMonth: data.yearMonth,
      currency: data.currency,
      totalMinor: moneyToString(data.totalMinor),
      members: data.members.map((member) => ({
        userId: member.userId,
        label: member.label,
        amountMinor: moneyToString(member.amountMinor),
      })),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
