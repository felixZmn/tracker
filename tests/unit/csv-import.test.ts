import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildImportPlan,
  detectDelimiter,
  importerIdentity,
  parseGermanBetragToSignedMinor,
  parseGermanDate,
} from "@/src/server/domain/csv-import";

const fixtures = join(process.cwd(), "tests/fixtures");

describe("csv-import parse", () => {
  it("parses German Betrag to exact signed minor units", () => {
    expect(parseGermanBetragToSignedMinor("  2.800,00 € ")).toBe(280000n);
    expect(parseGermanBetragToSignedMinor("- 90,87 € ")).toBe(-9087n);
    expect(parseGermanBetragToSignedMinor("  100,00 € ")).toBe(10000n);
  });

  it("fails zero Betrag", () => {
    expect(() => parseGermanBetragToSignedMinor("0,00 €")).toThrow(/zero/i);
  });

  it("parses DD.MM.YYYY as UTC calendar day", () => {
    const d = parseGermanDate("01.01.2026");
    expect(d.toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });

  it("detects comma and semicolon delimiters", () => {
    const comma = readFileSync(join(fixtures, "csv-import-sample.csv"), "utf8");
    const semi = readFileSync(
      join(fixtures, "csv-import-sample-semi.csv"),
      "utf8",
    );
    expect(detectDelimiter(comma)).toBe(",");
    expect(detectDelimiter(semi)).toBe(";");
  });

  it("ignores trailing empty columns", () => {
    const csv = `Titel,Beschreibung,Betrag,Kategorie,Datum,Wer,Account,Geteilt,,,
X,,"  10,00 € ",Cat,01.01.2026,Felix,Cash,FALSE,,,
`;
    const plan = buildImportPlan(csv, { identity: "Felix" });
    expect(plan.report.failedCount).toBe(0);
    expect(
      plan.actions.some(
        (a) => a.kind === "create_transaction" && a.row.title === "X",
      ),
    ).toBe(true);
  });

  it("importerIdentity prefers display name then email", () => {
    expect(importerIdentity("Felix", "a@b.c")).toBe("Felix");
    expect(importerIdentity("  ", "a@b.c")).toBe("a@b.c");
    expect(importerIdentity(null, null)).toBeNull();
  });

  it("skips non-matching Wer and pairs transfers", () => {
    const csv = readFileSync(join(fixtures, "csv-import-sample.csv"), "utf8");
    const plan = buildImportPlan(csv, { identity: "Felix" });
    expect(
      plan.actions.some(
        (a) =>
          a.kind === "skip" &&
          a.row.who === "Marlene",
      ),
    ).toBe(true);
    const transfers = plan.actions.filter((a) => a.kind === "create_transfer");
    expect(transfers.length).toBe(2);
    expect(
      plan.report.rows.some(
        (r) => r.status === "failed" && /household/i.test(r.message),
      ),
    ).toBe(true);
  });

  it("requires identity", () => {
    expect(() =>
      buildImportPlan("Titel,Beschreibung,Betrag,Kategorie,Datum,Wer,Account,Geteilt\n", {
        identity: null,
      }),
    ).toThrow(/display name or email/i);
  });

  it("fails empty title and zero amount as failed rows", () => {
    const csv = `Titel,Beschreibung,Betrag,Kategorie,Datum,Wer,Account,Geteilt
,,"  10,00 € ",Cat,01.01.2026,Felix,Cash,FALSE
Zero,,"  0,00 € ",Cat,01.01.2026,Felix,Cash,FALSE
`;
    const plan = buildImportPlan(csv, { identity: "Felix" });
    expect(plan.report.failedCount).toBe(2);
    expect(
      plan.report.rows.some((r) => /Titel is required/i.test(r.message)),
    ).toBe(true);
    expect(
      plan.report.rows.some((r) => /zero/i.test(r.message)),
    ).toBe(true);
  });

  it("pairs opposite-sign transfer rows and leaves unpaired as transaction", () => {
    const csv = `Titel,Beschreibung,Betrag,Kategorie,Datum,Wer,Account,Geteilt
Move,,"- 50,00 € ",Transfer,03.01.2026,Felix,Giro,FALSE
Move,,"  50,00 € ",Sparen,03.01.2026,Felix,Fonds,FALSE
Lone Transfer,,"- 25,00 € ",Transfer,04.01.2026,Felix,Giro,FALSE
`;
    const plan = buildImportPlan(csv, { identity: "Felix" });
    expect(plan.actions.filter((a) => a.kind === "create_transfer")).toHaveLength(
      1,
    );
    const lone = plan.actions.find(
      (a) =>
        a.kind === "create_transaction" && a.row.title === "Lone Transfer",
    );
    expect(lone).toBeTruthy();
    expect(lone && lone.kind === "create_transaction" && lone.type).toBe(
      "expense",
    );
  });

  it("ignores Geteilt on transfer pairs in the plan", () => {
    const csv = `Titel,Beschreibung,Betrag,Kategorie,Datum,Wer,Account,Geteilt
Pair,,"- 10,00 € ",X,05.01.2026,Felix,A,TRUE
Pair,,"  10,00 € ",Y,05.01.2026,Felix,B,TRUE
`;
    const plan = buildImportPlan(csv, { identity: "Felix", householdId: "hh1" });
    const transfers = plan.actions.filter((a) => a.kind === "create_transfer");
    expect(transfers).toHaveLength(1);
    expect(
      plan.actions.every((a) => a.kind !== "create_transaction"),
    ).toBe(true);
  });

  it("fails ambiguous multi-candidate transfer groups instead of guessing", () => {
    const csv = `Titel,Beschreibung,Betrag,Kategorie,Datum,Wer,Account,Geteilt
Move,,"- 50,00 € ",Transfer,03.01.2026,Felix,Giro,FALSE
Move,,"  50,00 € ",Sparen,03.01.2026,Felix,Fonds,FALSE
Move,,"  50,00 € ",Sparen,03.01.2026,Felix,Depot,FALSE
`;
    const plan = buildImportPlan(csv, { identity: "Felix" });
    expect(plan.actions.filter((a) => a.kind === "create_transfer")).toHaveLength(
      0,
    );
    expect(
      plan.actions.filter(
        (a) => a.kind === "fail" && /Ambiguous transfer/i.test(a.message),
      ).length,
    ).toBeGreaterThanOrEqual(2);
  });
});
