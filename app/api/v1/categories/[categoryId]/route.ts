import { z } from "zod";
import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { serializeCategory } from "@/src/server/api/serialize";
import { updateCategory } from "@/src/server/services/category-service";

const PatchSchema = z
  .object({
    name: z.string().min(1).optional(),
    helpText: z.string().nullable().optional(),
    archived: z.literal(true).optional(),
  })
  .refine(
    (body) =>
      body.name !== undefined ||
      body.helpText !== undefined ||
      body.archived === true,
    { message: "At least one field is required" },
  );

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ categoryId: string }> },
) {
  try {
    const user = await requireUser();
    const { categoryId } = await ctx.params;
    const body = PatchSchema.parse(await request.json());
    const category = await updateCategory(user.id, categoryId, body);
    return jsonOk(serializeCategory(category));
  } catch (err) {
    return handleRouteError(err);
  }
}
