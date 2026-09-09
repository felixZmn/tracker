import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const renovateWorkflow = readFileSync(
  resolve(root, ".github/workflows/renovate.yml"),
  "utf8",
);
const renovate = JSON.parse(
  readFileSync(resolve(root, "renovate.json"), "utf8"),
) as {
  schedule?: string[];
  enabledManagers?: string[];
  extends?: string[];
  packageRules?: Array<{
    matchUpdateTypes?: string[];
    automerge?: boolean;
    groupName?: string;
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
    expect(minorPatch?.groupName).toBe("all non-major dependencies");
    expect(renovate.extends ?? []).toEqual(
      expect.arrayContaining(["group:allNonMajor"]),
    );

    const major = renovate.packageRules?.find(
      (r) => r.matchUpdateTypes?.includes("major") && r.automerge === false,
    );
    expect(major).toBeTruthy();

    const majorAutomerge = renovate.packageRules?.find(
      (r) => r.matchUpdateTypes?.includes("major") && r.automerge === true,
    );
    expect(majorAutomerge).toBeUndefined();
  });

  it("installs pnpm and helm before npx renovate (global binarySource)", () => {
    expect(renovateWorkflow).toMatch(/pnpm\/action-setup@/);
    expect(renovateWorkflow).toMatch(/azure\/setup-helm@/);
    expect(renovateWorkflow).toMatch(/node-version:\s*["']?24["']?/);
    expect(renovateWorkflow).toMatch(/npx --yes renovate@44/);
  });
});
