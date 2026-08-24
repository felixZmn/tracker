import { z } from "zod";
import { requireUser } from "@/src/server/auth/session";
import { jsonCreated, jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { serializeCategory } from "@/src/server/api/serialize";
import {
  createCategory,
  listCategories,
} from "@/src/server/services/category-service";

const CreateSchema = z.object({
  name: z.string().min(1),
  kind: z.enum(["income", "expense"]),
  helpText: z.string().nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireUser();
    const items = await listCategories(user.id);
    return jsonOk({ items: items.map(serializeCategory) });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = CreateSchema.parse(await request.json());
    const category = await createCategory(user.id, body);
    return jsonCreated(serializeCategory(category));
  } catch (err) {
    return handleRouteError(err);
  }
}
