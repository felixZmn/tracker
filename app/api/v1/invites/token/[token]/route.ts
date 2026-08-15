import { NextResponse } from "next/server";
import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { ServiceError } from "@/src/server/api/service-error";
import { getInviteByToken } from "@/src/server/services/invite-service";

type Params = { params: Promise<{ token: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { token } = await params;
    const invite = await getInviteByToken(token, user.id);
    return jsonOk(invite);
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
