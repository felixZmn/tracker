import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { ServiceError } from "@/src/server/api/service-error";
import { acceptInviteByToken } from "@/src/server/services/invite-service";

type Params = { params: Promise<{ token: string }> };

const BodySchema = z.object({
  shares: z.array(
    z.object({
      userId: z.string().min(1),
      shareBps: z.number().int().min(0).max(10000),
    }),
  ),
});

export async function POST(request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { token } = await params;
    const body = BodySchema.parse(await request.json());
    const result = await acceptInviteByToken(user.id, token, body.shares);
    return jsonOk(result);
  } catch (err) {
    if (err instanceof ServiceError && err.code === "not_found") {
      return NextResponse.json(
        { error: { code: "not_found", message: err.message } },
        { status: 410 },
      );
    }
    return handleRouteError(err);
  }
}
