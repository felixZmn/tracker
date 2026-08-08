import { z } from "zod";
import { requireUser } from "@/src/server/auth/session";
import { jsonCreated } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { YearMonthSchema } from "@/src/lib/schemas";
import { settleHouseholdMonth } from "@/src/server/services/settlement-service";

const BodySchema = z.object({
  yearMonth: YearMonthSchema,
});

export async function POST(
  request: Request,
  ctx: { params: Promise<{ householdId: string }> },
) {
  try {
    const user = await requireUser();
    const { householdId } = await ctx.params;
    const body = BodySchema.parse(await request.json());
    const settlement = await settleHouseholdMonth(
      user.id,
      householdId,
      body.yearMonth,
    );
    return jsonCreated(settlement);
  } catch (err) {
    return handleRouteError(err);
  }
}
