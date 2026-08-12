import { requireUser } from "@/src/server/auth/session";
import { jsonNoContent, jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { serializeTransaction } from "@/src/server/api/serialize";
import { TransactionPatchBodySchema } from "@/src/lib/schemas";
import {
  deleteTransaction,
  getTransactionForActor,
  updateTransaction,
} from "@/src/server/services/transaction-service";

type Params = { params: Promise<{ transactionId: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { transactionId } = await params;
    const tx = await getTransactionForActor(user.id, transactionId);
    return jsonOk(
      serializeTransaction(tx, {
        owner: tx.user,
        recordedBy: tx.createdBy,
        lastUpdatedBy: tx.updatedBy,
      }),
    );
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { transactionId } = await params;
    const body = TransactionPatchBodySchema.parse(await request.json());
    const tx = await updateTransaction(user.id, transactionId, body);
    return jsonOk(serializeTransaction(tx));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { transactionId } = await params;
    await deleteTransaction(user.id, transactionId);
    return jsonNoContent();
  } catch (err) {
    return handleRouteError(err);
  }
}
