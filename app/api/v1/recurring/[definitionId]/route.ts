import { requireUser } from "@/src/server/auth/session";
import { jsonNoContent, jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { serializeRecurring } from "@/src/server/api/serialize";
import { RecurringPatchBodySchema } from "@/src/lib/schemas";
import {
  deleteRecurringDefinition,
  patchRecurringDefinition,
} from "@/src/server/services/recurring-service";

type Params = { params: Promise<{ definitionId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { definitionId } = await params;
    const body = RecurringPatchBodySchema.parse(await request.json());
    const definition = await patchRecurringDefinition(user.id, definitionId, {
      ...body,
      amountMinor: body.amountMinor,
    });
    return jsonOk(serializeRecurring(definition));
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
