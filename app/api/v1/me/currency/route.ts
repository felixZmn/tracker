import { z } from "zod";
import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { serializeUser } from "@/src/server/api/serialize";
import { CurrencyCodeSchema } from "@/src/lib/schemas";
import { setUserCurrency } from "@/src/server/services/currency-service";

const BodySchema = z.object({
  currency: CurrencyCodeSchema,
});

export async function PUT(request: Request) {
  try {
    const user = await requireUser();
    const body = BodySchema.parse(await request.json());
    const updated = await setUserCurrency(user.id, body.currency);
    return jsonOk(serializeUser(updated));
  } catch (err) {
    return handleRouteError(err);
  }
}
