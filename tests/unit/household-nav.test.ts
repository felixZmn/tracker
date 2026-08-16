import { describe, expect, it } from "vitest";
import { resolvePrimaryHousehold } from "@/src/lib/household-nav";

describe("resolvePrimaryHousehold", () => {
  it("uses last-used when it is still a membership", () => {
    expect(
      resolvePrimaryHousehold({
        lastUsedId: "b",
        membershipIds: ["a", "b", "c"],
      }),
    ).toBe("b");
  });

  it("ignores stale last-used and falls back to lexicographic min id", () => {
    expect(
      resolvePrimaryHousehold({
        lastUsedId: "gone",
        membershipIds: ["zeta", "alpha"],
      }),
    ).toBe("alpha");
  });

  it("returns null when there are no memberships", () => {
    expect(
      resolvePrimaryHousehold({
        lastUsedId: "a",
        membershipIds: [],
      }),
    ).toBeNull();
  });

  it("uses lexicographic min id when last-used is null", () => {
    expect(
      resolvePrimaryHousehold({
        lastUsedId: null,
        membershipIds: ["m2", "m1"],
      }),
    ).toBe("m1");
  });
});
