import { z } from "zod";
import { requireUser } from "@/src/server/auth/session";
import { jsonCreated, jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import {
  PositiveMoneyMinorSchema,
  DayOfMonthSchema,
} from "@/src/lib/schemas";
import {
  createRecurringDefinition,
  listRecurringDefinitions,
  serializeRecurringDefinition,
} from "@/src/server/services/recurring-service";

const CreateSchema = z.object({
  kind: z.enum(["income", "expense"]),
  title: z.string().min(1),
  description: z.string().max(2000).optional().nullable(),
  amountMinor: PositiveMoneyMinorSchema,
  accountId: z.string().min(1),
  categoryId: z.string().min(1),
  householdId: z.string().min(1).optional().nullable(),
  dayOfMonth: DayOfMonthSchema,
  active: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireUser();
    const items = await listRecurringDefinitions(user.id);
    return jsonOk({ items: items.map(serializeRecurringDefinition) });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = CreateSchema.parse(await request.json());
    const definition = await createRecurringDefinition(user.id, {
      ...body,
      amountMinor: body.amountMinor,
    });
    return jsonCreated(serializeRecurringDefinition(definition));
  } catch (err) {
    return handleRouteError(err);
  }
}
