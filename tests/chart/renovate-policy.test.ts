import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const renovate = JSON.parse(
  readFileSync(resolve(__dirname, "../../renovate.json"), "utf8"),
) as {
  schedule?: string[];
  enabledManagers?: string[];
  packageRules?: Array<{
    matchUpdateTypes?: string[];
    automerge?: boolean;
    description?: string;
  }>;
};

describe("renovate policy", () => {
  it("runs on a weekly schedule", () => {
    expect(renovate.schedule?.length).toBeGreaterThan(0);
    const joined = (renovate.schedule ?? []).join(" ").toLowerCase();
    expect(joined).toMatch(/monday|week/);
  });

  it("covers npm, docker, github-actions, and helm managers", () => {
    const managers = renovate.enabledManagers ?? [];
    expect(managers).toEqual(
      expect.arrayContaining([
        "npm",
        "dockerfile",
        "github-actions",
        "helmv3",
        "helm-values",
      ]),
    );
  });

  it("automerges minor and patch only", () => {
    const minorPatch = renovate.packageRules?.find(
      (r) =>
        r.matchUpdateTypes?.includes("minor") &&
        r.matchUpdateTypes?.includes("patch") &&
        r.automerge === true,
    );
    expect(minorPatch).toBeTruthy();

    const major = renovate.packageRules?.find(
      (r) => r.matchUpdateTypes?.includes("major") && r.automerge === false,
    );
    expect(major).toBeTruthy();

    const majorAutomerge = renovate.packageRules?.find(
      (r) => r.matchUpdateTypes?.includes("major") && r.automerge === true,
    );
    expect(majorAutomerge).toBeUndefined();
  });
});
