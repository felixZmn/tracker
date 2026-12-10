import { createHash } from "node:crypto";
import { Prisma } from "@/src/generated/prisma/client";
import { prisma } from "@/src/server/db/prisma";
import { ServiceError } from "@/src/server/api/service-error";
import {
  buildImportPlan,
  importerIdentity,
  type CsvImportReport,
  type CsvImportRowResult,
  type PlannedAction,
} from "@/src/server/domain/csv-import";
import { createAccount } from "@/src/server/services/account-service";
import { createCategory } from "@/src/server/services/category-service";
import { getHouseholdForMember } from "@/src/server/services/household-service";
import { createTransaction } from "@/src/server/services/transaction-service";
import { createTransfer } from "@/src/server/services/transfer-service";

function fileSha256(csvText: string): string {
  return createHash("sha256").update(csvText, "utf8").digest("hex");
}

/** Documented upload limit (data-model.md): 2 MB / 5_000 rows (rows enforced in domain). */
export const MAX_CSV_BYTES = 2 * 1024 * 1024;

export function assertCsvSize(byteLength: number): void {
  if (byteLength > MAX_CSV_BYTES) {
    throw new ServiceError(
      "validation_error",
      `CSV exceeds maximum size of ${MAX_CSV_BYTES} bytes`,
    );
  }
}

function wrapParseError(err: unknown): never {
  if (err instanceof ServiceError) throw err;
  const message =
    err instanceof Error && err.message.length > 0 && err.message.length < 200
      ? err.message
      : "Invalid CSV";
  throw new ServiceError("validation_error", message);
}

async function loadUserContext(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const identity = importerIdentity(user.displayName, user.email);
  const accounts = await prisma.account.findMany({
    where: { userId, archivedAt: null },
  });
  const categories = await prisma.category.findMany({
    where: { userId, archivedAt: null },
  });
  return { user, identity, accounts, categories };
}

async function assertHouseholdOptional(
  userId: string,
  householdId: string | null | undefined,
): Promise<string | null> {
  if (!householdId) return null;
  await getHouseholdForMember(userId, householdId);
  return householdId;
}

function existingMaps(
  accounts: { id: string; name: string }[],
  categories: { id: string; name: string; kind: string }[],
) {
  const accountByName = new Map<string, string>();
  const accountNames = new Set<string>();
  for (const a of accounts) {
    const key = a.name.trim().toLowerCase();
    accountByName.set(key, a.id);
    accountNames.add(key);
  }
  const categoryByKey = new Map<string, string>();
  const categoryKeys = new Set<string>();
  for (const c of categories) {
    const key = `${c.name.trim().toLowerCase()}\0${c.kind}`;
    categoryByKey.set(key, c.id);
    categoryKeys.add(key);
  }
  return { accountByName, accountNames, categoryByKey, categoryKeys };
}

export async function previewCsvImport(
  userId: string,
  csvText: string,
  householdId?: string | null,
): Promise<CsvImportReport> {
  assertCsvSize(Buffer.byteLength(csvText, "utf8"));
  const hh = await assertHouseholdOptional(userId, householdId);
  try {
    const { identity, accounts, categories } = await loadUserContext(userId);
    const { accountNames, categoryKeys } = existingMaps(accounts, categories);
    const plan = buildImportPlan(csvText, {
      identity,
      householdId: hh,
      existingAccountNames: accountNames,
      existingCategoryKeys: categoryKeys,
    });
    return plan.report;
  } catch (err) {
    wrapParseError(err);
  }
}

export type ConfirmCsvImportOptions = {
  /** When false, missing accounts/categories fail the row (US1). Default true (US2). */
  autoCreate?: boolean;
};

export async function confirmCsvImport(
  userId: string,
  csvText: string,
  householdId?: string | null,
  options: ConfirmCsvImportOptions = {},
): Promise<CsvImportReport> {
  const autoCreate = options.autoCreate !== false;
  assertCsvSize(Buffer.byteLength(csvText, "utf8"));
  const hh = await assertHouseholdOptional(userId, householdId);
  const digest = fileSha256(csvText);
  const existingBatch = await prisma.importBatch.findUnique({
    where: { userId_fileSha256: { userId, fileSha256: digest } },
  });
  if (existingBatch) {
    throw new ServiceError(
      "conflict",
      "This CSV was already imported; re-upload a changed file to import again",
    );
  }

  let plan;
  try {
    const ctx = await loadUserContext(userId);
    const maps = existingMaps(ctx.accounts, ctx.categories);
    plan = buildImportPlan(csvText, {
      identity: ctx.identity,
      householdId: hh,
      existingAccountNames: maps.accountNames,
      existingCategoryKeys: maps.categoryKeys,
    });
  } catch (err) {
    wrapParseError(err);
  }

  const { accountByName, categoryByKey } = existingMaps(
    await prisma.account.findMany({ where: { userId, archivedAt: null } }),
    await prisma.category.findMany({ where: { userId, archivedAt: null } }),
  );

  const accountsCreated: string[] = [];
  const categoriesCreated: { name: string; kind: "income" | "expense" }[] = [];

  if (autoCreate) {
    for (const name of plan.accountsToCreate) {
      const key = name.trim().toLowerCase();
      if (accountByName.has(key)) continue;
      const created = await createAccount(userId, { name });
      accountByName.set(key, created.id);
      accountsCreated.push(created.name);
    }
    for (const cat of plan.categoriesToCreate) {
      const key = `${cat.name.trim().toLowerCase()}\0${cat.kind}`;
      if (categoryByKey.has(key)) continue;
      const created = await createCategory(userId, {
        name: cat.name,
        kind: cat.kind,
      });
      categoryByKey.set(key, created.id);
      categoriesCreated.push({ name: created.name, kind: cat.kind });
    }
  }

  const rowResults: CsvImportRowResult[] = [];
  let createdCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  async function resolveAccount(name: string): Promise<string | null> {
    return accountByName.get(name.trim().toLowerCase()) ?? null;
  }

  async function resolveCategory(
    name: string,
    kind: "income" | "expense",
  ): Promise<string | null> {
    return categoryByKey.get(`${name.trim().toLowerCase()}\0${kind}`) ?? null;
  }

  async function applyAction(action: PlannedAction): Promise<void> {
    if (action.kind === "skip") {
      skippedCount++;
      rowResults.push({
        lineNumber: action.row.lineNumber,
        status: "skipped",
        message: action.message,
        title: action.row.title,
      });
      return;
    }
    if (action.kind === "fail") {
      failedCount++;
      rowResults.push({
        lineNumber: action.lineNumber,
        status: "failed",
        message: action.message,
        title: action.title,
      });
      return;
    }

    if (action.kind === "create_transfer") {
      try {
        const fromId = await resolveAccount(action.outflow.accountName);
        const toId = await resolveAccount(action.inflow.accountName);
        if (!fromId || !toId) {
          failedCount += 2;
          const msg = "Account not found — create it before import or enable auto-create";
          rowResults.push({
            lineNumber: action.outflow.lineNumber,
            status: "failed",
            message: msg,
            title: action.outflow.title,
            amountMinor: (-action.amountMinor).toString(),
            pairedLineNumber: action.inflow.lineNumber,
          });
          rowResults.push({
            lineNumber: action.inflow.lineNumber,
            status: "failed",
            message: msg,
            title: action.inflow.title,
            amountMinor: action.amountMinor.toString(),
            pairedLineNumber: action.outflow.lineNumber,
          });
          return;
        }
        await createTransfer(userId, {
          fromAccountId: fromId,
          toAccountId: toId,
          amountMinor: action.amountMinor.toString(),
          title: action.outflow.title,
          description: action.outflow.description ?? action.inflow.description,
          effectiveAt: action.outflow.effectiveAt,
        });
        createdCount++;
        rowResults.push({
          lineNumber: action.outflow.lineNumber,
          status: "created",
          message: `Created transfer with line ${action.inflow.lineNumber}`,
          title: action.outflow.title,
          amountMinor: (-action.amountMinor).toString(),
          pairedLineNumber: action.inflow.lineNumber,
          householdTagged: false,
        });
        rowResults.push({
          lineNumber: action.inflow.lineNumber,
          status: "created",
          message: `Paired with line ${action.outflow.lineNumber}`,
          title: action.inflow.title,
          amountMinor: action.amountMinor.toString(),
          pairedLineNumber: action.outflow.lineNumber,
          householdTagged: false,
        });
      } catch (err) {
        failedCount += 2;
        const message =
          err instanceof ServiceError ? err.message : "Could not create transfer";
        rowResults.push({
          lineNumber: action.outflow.lineNumber,
          status: "failed",
          message,
          title: action.outflow.title,
          pairedLineNumber: action.inflow.lineNumber,
        });
        rowResults.push({
          lineNumber: action.inflow.lineNumber,
          status: "failed",
          message,
          title: action.inflow.title,
          pairedLineNumber: action.outflow.lineNumber,
        });
      }
      return;
    }

    // create_transaction
    try {
      const accountId = await resolveAccount(action.row.accountName);
      const categoryId = await resolveCategory(
        action.row.categoryName,
        action.type,
      );
      if (!accountId) {
        failedCount++;
        rowResults.push({
          lineNumber: action.row.lineNumber,
          status: "failed",
          message: "Account not found — create it before import or enable auto-create",
          title: action.row.title,
          amountMinor: action.row.signedMinor.toString(),
        });
        return;
      }
      if (!categoryId) {
        failedCount++;
        rowResults.push({
          lineNumber: action.row.lineNumber,
          status: "failed",
          message:
            "Category not found for this kind — create it before import or enable auto-create",
          title: action.row.title,
          amountMinor: action.row.signedMinor.toString(),
        });
        return;
      }
      const abs =
        action.row.signedMinor < 0n
          ? -action.row.signedMinor
          : action.row.signedMinor;
      await createTransaction(userId, {
        type: action.type,
        title: action.row.title,
        description: action.row.description,
        amountMinor: abs.toString(),
        accountId,
        categoryId,
        effectiveAt: action.row.effectiveAt,
        householdId: action.householdTagged ? hh : null,
      });
      createdCount++;
      rowResults.push({
        lineNumber: action.row.lineNumber,
        status: "created",
        message: action.householdTagged
          ? "Created household-tagged transaction"
          : "Created transaction",
        title: action.row.title,
        amountMinor: action.row.signedMinor.toString(),
        householdTagged: action.householdTagged,
      });
    } catch (err) {
      failedCount++;
      rowResults.push({
        lineNumber: action.row.lineNumber,
        status: "failed",
        message:
          err instanceof ServiceError
            ? err.message
            : "Could not create transaction",
        title: action.row.title,
        amountMinor: action.row.signedMinor.toString(),
      });
    }
  }

  // Stable order by first line number of each action
  const sorted = [...plan.actions].sort((a, b) => {
    const line = (x: PlannedAction) =>
      x.kind === "create_transfer"
        ? Math.min(x.outflow.lineNumber, x.inflow.lineNumber)
        : x.kind === "fail"
          ? x.lineNumber
          : x.row.lineNumber;
    return line(a) - line(b);
  });

  for (const action of sorted) {
    await applyAction(action);
  }

  rowResults.sort((x, y) => x.lineNumber - y.lineNumber);

  if (failedCount === 0) {
    try {
      await prisma.importBatch.create({
        data: { userId, fileSha256: digest },
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        throw new ServiceError(
          "conflict",
          "This CSV was already imported; re-upload a changed file to import again",
        );
      }
      throw err;
    }
  }

  return {
    delimiter: plan.delimiter,
    createdCount,
    skippedCount,
    failedCount,
    accountsToCreate: accountsCreated,
    categoriesToCreate: categoriesCreated,
    rows: rowResults,
  };
}
