import { z } from "zod";
import { requireUser } from "@/src/server/auth/session";
import { jsonNoContent, jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import {
  PositiveMoneyMinorSchema,
  DayOfMonthSchema,
} from "@/src/lib/schemas";
import {
  deleteRecurringDefinition,
  patchRecurringDefinition,
  serializeRecurringDefinition,
} from "@/src/server/services/recurring-service";

type Params = { params: Promise<{ definitionId: string }> };

const PatchSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().max(2000).optional().nullable(),
  amountMinor: PositiveMoneyMinorSchema.optional(),
  accountId: z.string().min(1).optional(),
  categoryId: z.string().min(1).optional(),
  dayOfMonth: DayOfMonthSchema.optional(),
  active: z.boolean().optional(),
});

export async function PATCH(request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { definitionId } = await params;
    const body = PatchSchema.parse(await request.json());
    const definition = await patchRecurringDefinition(user.id, definitionId, {
      ...body,
      amountMinor: body.amountMinor,
    });
    return jsonOk(serializeRecurringDefinition(definition));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { definitionId } = await params;
    await deleteRecurringDefinition(user.id, definitionId);
    return jsonNoContent();
  } catch (err) {
    return handleRouteError(err);
  }
}
