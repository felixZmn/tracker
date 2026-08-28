import { describe, expect, it } from "vitest";
import { withPublicSchema } from "@/src/server/db/database-url";

describe("withPublicSchema", () => {
  it("appends schema=public when missing", () => {
    expect(withPublicSchema("postgresql://u:p@h:5432/db")).toBe(
      "postgresql://u:p@h:5432/db?schema=public",
    );
  });

  it("appends with & when other query params exist", () => {
    expect(
      withPublicSchema(
        "postgresql://u:p@h:5432/db?options=-csearch_path%3Dpublic",
      ),
    ).toBe(
      "postgresql://u:p@h:5432/db?options=-csearch_path%3Dpublic&schema=public",
    );
  });

  it("leaves an existing schema= param alone", () => {
    const url = "postgresql://u:p@h:5432/db?schema=public";
    expect(withPublicSchema(url)).toBe(url);
  });
});
