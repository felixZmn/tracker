import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const dialog = readFileSync(resolve("src/components/EditTransactionDialog.tsx"), "utf8");

describe("edit posted recurring transaction dialog", () => {
  it("states that a recurring save changes only this transaction", () => {
    expect(dialog).toContain(
      "This save changes only this transaction. The recurring rule and other months stay the same.",
    );
    expect(dialog).toContain("transaction.fromRecurring ?");
    expect(dialog).not.toContain("SplitOverrideEditor");
  });

  it("edits a transfer only when it was posted by a recurring rule", () => {
    expect(dialog).toContain(
      'tx.type !== "settlement" && (tx.type !== "transfer" || tx.fromRecurring)',
    );
    expect(dialog).toContain("transferToAccountId");
    expect(dialog).toContain('transaction.type === "transfer"');
    expect(dialog).toContain('transaction.type !== "transfer"');
  });
});
