import { z } from "zod";
import { requireUser } from "@/src/server/auth/session";
import { jsonCreated, jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import {
  createSplitRatioVersion,
  listSplitRatioVersions,
} from "@/src/server/services/household-service";

const CreateSchema = z.object({
  shares: z.array(
    z.object({
      userId: z.string().min(1),
      shareBps: z.number().int().min(0).max(10000),
    }),
  ),
  effectiveFrom: z.string().datetime({ offset: true }).optional(),
});

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ householdId: string }> },
) {
  try {
    const user = await requireUser();
    const { householdId } = await ctx.params;
    const items = await listSplitRatioVersions(user.id, householdId);
    return jsonOk({
      items: items.map((v) => ({
        ...v,
        effectiveFrom: v.effectiveFrom.toISOString(),
        effectiveTo: v.effectiveTo?.toISOString() ?? null,
      })),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(
  request: Request,
  ctx: { params: Promise<{ householdId: string }> },
) {
  try {
    const user = await requireUser();
    const { householdId } = await ctx.params;
    const body = CreateSchema.parse(await request.json());
    const version = await createSplitRatioVersion(
      user.id,
      householdId,
      body.shares,
      body.effectiveFrom ? new Date(body.effectiveFrom) : undefined,
    );
    return jsonCreated({
      ...version,
      effectiveFrom: version.effectiveFrom.toISOString(),
      effectiveTo: version.effectiveTo?.toISOString() ?? null,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
