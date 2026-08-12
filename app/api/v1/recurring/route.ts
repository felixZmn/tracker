import { requireUser } from "@/src/server/auth/session";
import { jsonCreated, jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { serializeRecurring } from "@/src/server/api/serialize";
import { RecurringCreateBodySchema } from "@/src/lib/schemas";
import {
  createRecurringDefinition,
  listRecurringDefinitions,
} from "@/src/server/services/recurring-service";

export async function GET() {
  try {
    const user = await requireUser();
    const items = await listRecurringDefinitions(user.id);
    return jsonOk({
      items: items.map((definition) =>
        serializeRecurring(definition, {
          owner: definition.user,
          recordedBy: definition.createdBy,
          lastUpdatedBy: definition.updatedBy,
        }),
      ),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = RecurringCreateBodySchema.parse(await request.json());
    const definition = await createRecurringDefinition(user.id, {
      ...body,
      amountMinor: body.amountMinor,
    });
    return jsonCreated(serializeRecurring(definition));
  } catch (err) {
    return handleRouteError(err);
  }
}
