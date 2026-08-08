import { requireUser } from "@/src/server/auth/session";
import { jsonCreated } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { serializeTransaction } from "@/src/server/api/serialize";
import { TransferCreateSchema } from "@/src/lib/schemas";
import { createTransfer } from "@/src/server/services/transfer-service";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = TransferCreateSchema.parse(await request.json());
    const tx = await createTransfer(user.id, {
      fromAccountId: body.fromAccountId,
      toAccountId: body.toAccountId,
      amountMinor: body.amountMinor,
      title: body.title,
      description: body.description,
      effectiveAt: body.effectiveAt,
    });
    return jsonCreated(serializeTransaction(tx));
  } catch (err) {
    return handleRouteError(err);
  }
}
