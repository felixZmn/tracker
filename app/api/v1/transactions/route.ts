import { z } from "zod";
import { requireUser } from "@/src/server/auth/session";
import { jsonCreated, jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { serializeTransaction } from "@/src/server/api/serialize";
import { MoneyMinorSchema, YearMonthSchema } from "@/src/lib/schemas";
import {
  createTransaction,
  listTransactions,
} from "@/src/server/services/transaction-service";

const ShareSchema = z.object({
  userId: z.string().min(1),
  shareBps: z.number().int().min(0).max(10000),
});

const CreateSchema = z.object({
  type: z.enum(["income", "expense"]),
  title: z.string().min(1),
  description: z.string().optional(),
  amountMinor: MoneyMinorSchema,
  accountId: z.string().min(1),
  categoryId: z.string().min(1),
  effectiveAt: z.string().datetime({ offset: true }).or(z.string().min(1)),
  householdId: z.string().min(1).optional(),
  splitOverride: z.array(ShareSchema).optional(),
});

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
    return jsonOk({ items: items.map(serializeTransaction) });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = CreateSchema.parse(await request.json());
    const tx = await createTransaction(user.id, {
      ...body,
      amountMinor: body.amountMinor,
    });
    return jsonCreated(serializeTransaction(tx));
  } catch (err) {
    return handleRouteError(err);
  }
}
