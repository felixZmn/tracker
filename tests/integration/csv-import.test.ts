import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/src/server/db/prisma";
import { createTestUser, cleanupUser } from "./helpers";
import { createHousehold } from "@/src/server/services/household-service";
import { createAccount } from "@/src/server/services/account-service";
import { createCategory } from "@/src/server/services/category-service";
import {
  confirmCsvImport,
  previewCsvImport,
} from "@/src/server/services/import-service";
import { getBalancesOverview } from "@/src/server/services/balance-service";
import { ServiceError } from "@/src/server/api/service-error";

const fixtures = join(process.cwd(), "tests/fixtures");
const userIds: string[] = [];

afterEach(async () => {
  for (const id of userIds.splice(0)) {
    await cleanupUser(id);
  }
});

async function userAsFelix(suffix: string) {
  const u = await createTestUser(suffix);
  userIds.push(u.user.id);
  await prisma.user.update({
    where: { id: u.user.id },
    data: { displayName: "Felix" },
  });
  return u;
}

describe("csv import integration", () => {
  it("preview creates no accounts, categories, or transactions", async () => {
    const u = await userAsFelix("imp-prev");
    const beforeAccounts = await prisma.account.count({
      where: { userId: u.user.id },
    });
    const beforeCats = await prisma.category.count({
      where: { userId: u.user.id },
    });
    const beforeTx = await prisma.transaction.count({
      where: { userId: u.user.id },
    });

    const csv = readFileSync(join(fixtures, "csv-import-sample.csv"), "utf8");
    const report = await previewCsvImport(u.user.id, csv);

    expect(report.createdCount).toBeGreaterThan(0);
    expect(await prisma.account.count({ where: { userId: u.user.id } })).toBe(
      beforeAccounts,
    );
    expect(await prisma.category.count({ where: { userId: u.user.id } })).toBe(
      beforeCats,
    );
    expect(
      await prisma.transaction.count({ where: { userId: u.user.id } }),
    ).toBe(beforeTx);
  });

  it("confirm with pre-seeded accounts/categories imports exact amounts (resolve-only)", async () => {
    const u = await userAsFelix("imp-seed");
    await createAccount(u.user.id, { name: "Girokonto" });
    await createAccount(u.user.id, { name: "Fonds" });
    await createCategory(u.user.id, { name: "Gehalt", kind: "income" });
    await createCategory(u.user.id, { name: "Versicherung", kind: "expense" });
    await createCategory(u.user.id, { name: "Essen", kind: "expense" });
    // Transfer category names unused for pairs; unpaired Transfer expense needs expense cat
    await createCategory(u.user.id, { name: "Transfer", kind: "expense" });
    await createCategory(u.user.id, { name: "Sparen", kind: "income" });

    const csv = `Titel,Beschreibung,Betrag,Kategorie,Datum,Wer,Account,Geteilt
Gehalt,,"  2.800,00 € ",Gehalt,01.01.2026,Felix,Girokonto,FALSE
Berufsunfähigkeitsversicherung,,"- 90,87 € ",Versicherung,01.01.2026,Felix,Girokonto,FALSE
Marlene Row,,"  10,00 € ",Gehalt,01.01.2026,Marlene,Girokonto,FALSE
`;
    const report = await confirmCsvImport(u.user.id, csv, null, {
      autoCreate: false,
    });

    expect(report.skippedCount).toBe(1);
    expect(report.createdCount).toBe(2);
    const txs = await prisma.transaction.findMany({
      where: { userId: u.user.id, voidedAt: null, type: { in: ["income", "expense"] } },
      orderBy: { title: "asc" },
    });
    const gehalt = txs.find((t) => t.title === "Gehalt");
    const vers = txs.find((t) => t.title === "Berufsunfähigkeitsversicherung");
    expect(gehalt?.amountMinor).toBe(280000n);
    expect(gehalt?.type).toBe("income");
    expect(gehalt?.effectiveAt.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(vers?.amountMinor).toBe(9087n);
    expect(vers?.type).toBe("expense");
  });

  it("auto-creates missing accounts/categories on confirm only", async () => {
    const u = await userAsFelix("imp-auto");
    const csv = `Titel,Beschreibung,Betrag,Kategorie,Datum,Wer,Account,Geteilt
Coffee,,"- 3,50 € ",Cafe,02.01.2026,Felix,BaristaCard,FALSE
`;
    await previewCsvImport(u.user.id, csv);
    expect(
      await prisma.account.findFirst({
        where: { userId: u.user.id, name: "BaristaCard" },
      }),
    ).toBeNull();

    const report = await confirmCsvImport(u.user.id, csv);
    expect(report.createdCount).toBe(1);
    expect(report.accountsToCreate).toContain("BaristaCard");
    expect(
      report.categoriesToCreate.some(
        (c) => c.name === "Cafe" && c.kind === "expense",
      ),
    ).toBe(true);
    const acc = await prisma.account.findFirst({
      where: { userId: u.user.id, name: "BaristaCard" },
    });
    expect(acc).toBeTruthy();
    const cat = await prisma.category.findFirst({
      where: { userId: u.user.id, name: "Cafe", kind: "expense" },
    });
    expect(cat).toBeTruthy();
  });

  it("Geteilt without household fails; with household tags; non-member 403", async () => {
    const a = await userAsFelix("imp-hh-a");
    const b = await userAsFelix("imp-hh-b");
    const hh = await createHousehold(a.user.id, {
      name: "Home",
      currency: "EUR",
    });

    const sharedCsv = `Titel,Beschreibung,Betrag,Kategorie,Datum,Wer,Account,Geteilt
Shared Lunch,,"- 40,00 € ",Essen,09.08.2026,Felix,Girokonto,TRUE
`;

    const noHh = await confirmCsvImport(a.user.id, sharedCsv);
    expect(noHh.failedCount).toBe(1);
    expect(noHh.rows[0]?.message).toMatch(/household/i);

    const tagged = await confirmCsvImport(a.user.id, sharedCsv, hh.id);
    expect(tagged.createdCount).toBe(1);
    const tx = await prisma.transaction.findFirst({
      where: { userId: a.user.id, title: "Shared Lunch" },
    });
    expect(tx?.householdId).toBe(hh.id);

    await expect(
      previewCsvImport(b.user.id, sharedCsv, hh.id),
    ).rejects.toBeInstanceOf(ServiceError);
    await expect(previewCsvImport(b.user.id, sharedCsv, hh.id)).rejects.toMatchObject(
      { code: "forbidden" },
    );
  });

  it("backdates split coverage so Geteilt rows before household creation month import", async () => {
    const a = await userAsFelix("imp-hh-hist");
    const hh = await createHousehold(a.user.id, {
      name: "Home",
      currency: "EUR",
    });
    // Household created "now" (Aug 2026) — January must still import when tagged.
    const csv = `Titel,Beschreibung,Betrag,Kategorie,Datum,Wer,Account,Geteilt
Jan Shared,,"- 25,00 € ",Essen,15.01.2026,Felix,Girokonto,TRUE
Mar Shared,,"- 12,50 € ",Essen,03.03.2026,Felix,Girokonto,TRUE
`;
    const report = await confirmCsvImport(a.user.id, csv, hh.id);
    expect(report.failedCount).toBe(0);
    expect(report.createdCount).toBe(2);
    const txs = await prisma.transaction.findMany({
      where: { userId: a.user.id, householdId: hh.id, voidedAt: null },
      orderBy: { effectiveAt: "asc" },
    });
    expect(txs).toHaveLength(2);
    expect(txs[0]?.effectiveAt.toISOString()).toBe("2026-01-15T00:00:00.000Z");
    expect(txs[0]?.amountMinor).toBe(2500n);
    expect(txs[1]?.effectiveAt.toISOString()).toBe("2026-03-03T00:00:00.000Z");
  });

  it("transfer pair is balance-neutral and ignores Geteilt", async () => {
    const u = await userAsFelix("imp-xfer");
    const csv = `Titel,Beschreibung,Betrag,Kategorie,Datum,Wer,Account,Geteilt
Liechtenstein Life,,"- 100,00 € ",Transfer,01.01.2026,Felix,Girokonto,TRUE
Liechtenstein Life,,"  100,00 € ",Sparen,01.01.2026,Felix,Fonds,TRUE
`;
    const before = await getBalancesOverview(u.user.id);
    const report = await confirmCsvImport(u.user.id, csv, null);
    expect(report.createdCount).toBe(1);
    expect(
      report.rows.every((r) => r.householdTagged !== true),
    ).toBe(true);
    const after = await getBalancesOverview(u.user.id);
    expect(after.totalBalanceMinor).toBe(before.totalBalanceMinor);

    const transfer = await prisma.transaction.findFirst({
      where: { userId: u.user.id, type: "transfer", title: "Liechtenstein Life" },
    });
    expect(transfer).toBeTruthy();
    expect(transfer?.householdId).toBeNull();
  });

  it("error messages omit full CSV body", async () => {
    const u = await userAsFelix("imp-err");
    const secret = "SECRET_PAYLOAD_SHOULD_NOT_LEAK";
    const bad = `not,a,valid,header\n${secret},x,y\n`;
    try {
      await previewCsvImport(u.user.id, bad);
      expect.fail("expected validation error");
    } catch (err) {
      expect(err).toBeInstanceOf(ServiceError);
      expect(String((err as Error).message)).not.toContain(secret);
      expect(String((err as Error).message).length).toBeLessThan(200);
    }
  });

  it("semicolon fixture confirms", async () => {
    const u = await userAsFelix("imp-semi");
    const csv = readFileSync(
      join(fixtures, "csv-import-sample-semi.csv"),
      "utf8",
    );
    const report = await confirmCsvImport(u.user.id, csv);
    expect(report.delimiter).toBe(";");
    expect(report.createdCount).toBeGreaterThanOrEqual(2);
  });
});
