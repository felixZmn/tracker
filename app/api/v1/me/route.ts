import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import { serializeUser } from "@/src/server/api/serialize";

export async function GET() {
  try {
    const user = await requireUser();
    return jsonOk(serializeUser(user));
  } catch (err) {
    return handleRouteError(err);
  }
}
