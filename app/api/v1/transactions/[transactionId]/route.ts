import { z } from "zod";
import { requireUser } from "@/src/server/auth/session";
import { jsonNoContent, jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { serializeTransaction } from "@/src/server/api/serialize";
import { MoneyMinorSchema } from "@/src/lib/schemas";
import {
  deleteTransaction,
  updateTransaction,
} from "@/src/server/services/transaction-service";

type Params = { params: Promise<{ transactionId: string }> };

const PatchSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  amountMinor: MoneyMinorSchema.optional(),
  accountId: z.string().min(1).optional(),
  categoryId: z.string().min(1).optional(),
  effectiveAt: z.string().min(1).optional(),
  householdId: z.string().min(1).nullable().optional(),
  splitOverride: z
    .array(
      z.object({
        userId: z.string().min(1),
        shareBps: z.number().int().min(0).max(10000),
      }),
    )
    .nullable()
    .optional(),
});

export async function PATCH(request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { transactionId } = await params;
    const body = PatchSchema.parse(await request.json());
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
