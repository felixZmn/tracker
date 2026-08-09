import { requireUser } from "@/src/server/auth/session";
import { jsonOk } from "@/src/server/api/http";
import { handleRouteError } from "@/src/server/api/errors";
import {
  assertCsvSize,
  previewCsvImport,
} from "@/src/server/services/import-service";
import { ServiceError } from "@/src/server/api/service-error";

async function readCsvFromMultipart(request: Request): Promise<{
  text: string;
  householdId: string | null;
}> {
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    throw new ServiceError("validation_error", "file is required");
  }
  assertCsvSize(file.size);
  const text = await file.text();
  const householdRaw = form.get("householdId");
  const householdId =
    typeof householdRaw === "string" && householdRaw.trim()
      ? householdRaw.trim()
      : null;
  return { text, householdId };
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const { text, householdId } = await readCsvFromMultipart(request);
    const report = await previewCsvImport(user.id, text, householdId);
    return jsonOk(report);
  } catch (err) {
    return handleRouteError(err);
  }
}
