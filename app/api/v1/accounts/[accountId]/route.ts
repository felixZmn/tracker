import { z } from "zod";
import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { serializeAccount } from "@/src/server/api/serialize";
import { MoneyMinorSchema } from "@/src/lib/schemas";
import { patchAccount } from "@/src/server/services/account-service";

type Params = { params: Promise<{ accountId: string }> };

const PatchSchema = z.object({
  name: z.string().min(1).optional(),
  openingBalanceMinor: MoneyMinorSchema.optional(),
});

export async function PATCH(request: Request, { params }: Params) {
  try {
    const user = await requireUser();
    const { accountId } = await params;
    const body = PatchSchema.parse(await request.json());
    const account = await patchAccount(user.id, accountId, body);
    return jsonOk(serializeAccount(account));
  } catch (err) {
    return handleRouteError(err);
  }
}
