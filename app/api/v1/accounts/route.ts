import { z } from "zod";
import { requireUser } from "@/src/server/auth/session";
import { jsonCreated, jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { serializeAccount } from "@/src/server/api/serialize";
import {
  createAccount,
  listAccounts,
} from "@/src/server/services/account-service";

const CreateSchema = z.object({
  name: z.string().min(1),
  isDefault: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireUser();
    const items = await listAccounts(user.id);
    return jsonOk({ items: items.map(serializeAccount) });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = CreateSchema.parse(await request.json());
    const account = await createAccount(user.id, body);
    return jsonCreated(serializeAccount(account));
  } catch (err) {
    return handleRouteError(err);
  }
}
