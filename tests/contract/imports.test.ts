import { describe, expect, it } from "vitest";
import { CsvImportReportSchema } from "@/src/lib/schemas";

describe("CSV import OpenAPI contract", () => {
  it("accepts preview-shaped report", () => {
    const report = CsvImportReportSchema.parse({
      delimiter: ",",
      createdCount: 2,
      skippedCount: 1,
      failedCount: 0,
      accountsToCreate: ["Fonds"],
      categoriesToCreate: [{ name: "Gehalt", kind: "income" }],
      rows: [
        {
          lineNumber: 2,
          status: "create_transaction",
          message: "Will create transaction",
          title: "Gehalt",
          amountMinor: "280000",
          householdTagged: false,
        },
        {
          lineNumber: 3,
          status: "create_transfer",
          message: "Will create transfer with line 4",
          title: "Move",
          amountMinor: "-10000",
          pairedLineNumber: 4,
        },
        {
          lineNumber: 5,
          status: "skipped",
          message: 'Wer "Other" does not match importer',
          title: "X",
        },
      ],
    });
    expect(report.delimiter).toBe(",");
    expect(report.rows[1]?.status).toBe("create_transfer");
  });

  it("accepts confirm-shaped report with created status", () => {
    const report = CsvImportReportSchema.parse({
      delimiter: ";",
      createdCount: 1,
      skippedCount: 0,
      failedCount: 1,
      accountsToCreate: [],
      categoriesToCreate: [],
      rows: [
        {
          lineNumber: 2,
          status: "created",
          message: "Created transaction",
          title: "Ok",
          amountMinor: "-350",
        },
        {
          lineNumber: 3,
          status: "failed",
          message: "Geteilt=TRUE requires a household selection",
          title: "Shared",
        },
      ],
    });
    expect(report.rows.map((r) => r.status)).toEqual(["created", "failed"]);
  });

  it("rejects unknown row status", () => {
    expect(() =>
      CsvImportReportSchema.parse({
        delimiter: ",",
        createdCount: 0,
        skippedCount: 0,
        failedCount: 0,
        accountsToCreate: [],
        categoriesToCreate: [],
        rows: [
          {
            lineNumber: 1,
            status: "pending",
            message: "nope",
          },
        ],
      }),
    ).toThrow();
  });
});
