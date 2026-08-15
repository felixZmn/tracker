import { describe, expect, it } from "vitest";
import {
  canStartSettleAttempt,
  mapSettleUiStatus,
  memberDisplayLabel,
  obligationLine,
  sanitizeSettleError,
  SETTLE_ERROR_GENERIC,
  SETTLE_ERROR_NOTHING,
  settlePrimaryAction,
} from "@/src/lib/settle-view";

describe("mapSettleUiStatus and settlePrimaryAction", () => {
  it("maps live to not settled with Settle", () => {
    expect(mapSettleUiStatus("live")).toBe("not_settled");
    expect(settlePrimaryAction("live")).toBe("settle");
    expect(settlePrimaryAction("not_settled")).toBe("settle");
  });

  it("maps active to settled with no action", () => {
    expect(mapSettleUiStatus("active")).toBe("settled");
    expect(settlePrimaryAction("active")).toBe("none");
    expect(settlePrimaryAction("settled")).toBe("none");
  });

  it("maps stale to out of date with Re-settle", () => {
    expect(mapSettleUiStatus("stale")).toBe("out_of_date");
    expect(settlePrimaryAction("stale")).toBe("resettle");
    expect(settlePrimaryAction("out_of_date")).toBe("resettle");
  });
});

describe("obligationLine", () => {
  const labels = { a: "Alex", b: "Sam", c: "Pat" };

  it("uses You when the viewer is the payer", () => {
    expect(
      obligationLine({
        viewerUserId: "a",
        fromUserId: "a",
        toUserId: "b",
        memberLabels: labels,
      }),
    ).toBe("You owe Sam");
  });

  it("uses owes you when the viewer is the recipient", () => {
    expect(
      obligationLine({
        viewerUserId: "b",
        fromUserId: "a",
        toUserId: "b",
        memberLabels: labels,
      }),
    ).toBe("Alex owes you");
  });

  it("uses names for other rows", () => {
    expect(
      obligationLine({
        viewerUserId: "c",
        fromUserId: "a",
        toUserId: "b",
        memberLabels: labels,
      }),
    ).toBe("Alex owes Sam");
  });

  it("does not render two missing labels as identical Member", () => {
    const from = memberDisplayLabel("user-aaaa", {});
    const to = memberDisplayLabel("user-bbbb", { "user-bbbb": "Member" });
    expect(from).not.toBe(to);
    expect(from).toMatch(/^Member /);
    expect(to).toMatch(/^Member /);
    expect(from).not.toBe("Member");
    expect(to).not.toBe("Member");
  });
});

describe("canStartSettleAttempt", () => {
  it("is false while a settle is in flight", () => {
    expect(canStartSettleAttempt(true)).toBe(false);
    expect(canStartSettleAttempt(false)).toBe(true);
  });
});

describe("sanitizeSettleError", () => {
  it("passes through the existing nothing-to-settle message", () => {
    expect(sanitizeSettleError(SETTLE_ERROR_NOTHING)).toBe(SETTLE_ERROR_NOTHING);
  });

  it("strips emails and other-household identifiers", () => {
    expect(sanitizeSettleError("Denied for other@example.com")).toBe(
      SETTLE_ERROR_GENERIC,
    );
    expect(
      sanitizeSettleError("household 11111111-2222-3333-4444-555555555555 leaked"),
    ).toBe(SETTLE_ERROR_GENERIC);
    expect(sanitizeSettleError(null)).toBe(SETTLE_ERROR_GENERIC);
  });
});
