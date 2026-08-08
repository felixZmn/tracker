import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { serializeAccount } from "@/src/server/api/serialize";
import { setDefaultAccount } from "@/src/server/services/account-service";

type Params = { params: Promise<{ accountId: string }> };

export async function PUT(_request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { accountId } = await params;
    const account = await setDefaultAccount(user.id, accountId);
    return jsonOk(serializeAccount(account));
  } catch (err) {
    return handleRouteError(err);
  }
}
