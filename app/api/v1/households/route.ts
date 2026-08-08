import { z } from "zod";
import { requireUser } from "@/src/server/auth/session";
import { jsonCreated, jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { CurrencyCodeSchema } from "@/src/lib/schemas";
import {
  createHousehold,
  listHouseholdsForUser,
} from "@/src/server/services/household-service";

const CreateSchema = z.object({
  name: z.string().min(1),
  currency: CurrencyCodeSchema,
});

export async function GET() {
  try {
    const user = await requireUser();
    const items = await listHouseholdsForUser(user.id);
    return jsonOk({
      items: items.map((h) => ({
        id: h.id,
        name: h.name,
        currency: h.currency,
      })),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = CreateSchema.parse(await request.json());
    const household = await createHousehold(user.id, body);
    return jsonCreated({
      id: household.id,
      name: household.name,
      currency: household.currency,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
