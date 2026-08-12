import { requireUser } from "@/src/server/auth/session";
import { jsonCreated, jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { serializeTransaction } from "@/src/server/api/serialize";
import { TransactionCreateBodySchema, YearMonthSchema } from "@/src/lib/schemas";
import { createTransaction, listTransactions } from "@/src/server/services/transaction-service";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const yearMonthRaw = url.searchParams.get("yearMonth");
    let yearMonth: string | undefined;
    if (yearMonthRaw) {
      yearMonth = YearMonthSchema.parse(yearMonthRaw);
    }
    const items = await listTransactions(user.id, yearMonth);
    return jsonOk({
      items: items.map((tx) =>
        serializeTransaction(tx, {
          owner: tx.user,
          recordedBy: tx.createdBy,
          lastUpdatedBy: tx.updatedBy,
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
    const body = TransactionCreateBodySchema.parse(await request.json());
    const tx = await createTransaction(user.id, {
      type: body.type,
      title: body.title,
      description: body.description,
      amountMinor: body.amountMinor,
      accountId: body.accountId,
      categoryId: body.categoryId,
      effectiveAt: body.effectiveAt,
      householdId: body.householdId,
      ownerUserId: body.ownerUserId,
      splitOverride: body.splitOverride,
    });
    return jsonCreated(serializeTransaction(tx));
  } catch (err) {
    return handleRouteError(err);
  }
}
