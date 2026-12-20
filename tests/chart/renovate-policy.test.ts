import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const renovateWorkflow = readFileSync(
  resolve(root, ".github/workflows/renovate.yml"),
  "utf8",
);
const dockerfile = readFileSync(resolve(root, "Dockerfile"), "utf8");
const renovate = JSON.parse(
  readFileSync(resolve(root, "renovate.json"), "utf8"),
) as {
  schedule?: string[];
  prHourlyLimit?: number;
  prConcurrentLimit?: number;
  enabledManagers?: string[];
  extends?: string[];
  packageRules?: Array<{
    matchUpdateTypes?: string[];
    matchPackageNames?: string[];
    matchManagers?: string[];
    matchFileNames?: string[];
    matchDepNames?: string[];
    matchDatasources?: string[];
    allowedVersions?: string;
    automerge?: boolean;
    groupName?: string;
    description?: string;
  }>;
};

describe("renovate policy", () => {
  it("lets the weekly workflow cron decide when Renovate runs", () => {
    expect(renovate.schedule).toEqual(["at any time"]);
    expect(renovate.prHourlyLimit).toBe(0);
    expect(renovate.prConcurrentLimit).toBeGreaterThanOrEqual(20);
    expect(renovateWorkflow).toMatch(/cron:\s*["']0 3 \* \* 1["']/);
  });

  it("covers npm, docker, github-actions, and helm managers", () => {
    const managers = renovate.enabledManagers ?? [];
    expect(managers).toEqual(
      expect.arrayContaining([
        "npm",
        "dockerfile",
        "docker-compose",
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

  it("installs Docker pnpm from package.json packageManager", () => {
    expect(dockerfile).toMatch(/packageManager/);
    expect(dockerfile).not.toMatch(/npm install -g pnpm@\d/);
  });

  it("installs pnpm and helm before npx renovate (global binarySource)", () => {
    expect(renovateWorkflow).toMatch(/pnpm\/action-setup@/);
    expect(renovateWorkflow).toMatch(/azure\/setup-helm@/);
    expect(renovateWorkflow).toMatch(/node-version:\s*["']?24["']?/);
    expect(renovateWorkflow).toMatch(/npx --yes renovate@44/);
    expect(renovateWorkflow).toMatch(/RENOVATE_DOCKER_MAX_PAGES:\s*["']10["']/);
  });

  it("holds majors that cannot land yet", () => {
    const typescript = renovate.packageRules?.find(
      (r) => r.matchPackageNames?.includes("typescript") && r.allowedVersions === "<7",
    );
    expect(typescript).toBeTruthy();

    const renovateNode = renovate.packageRules?.find(
      (r) =>
        r.matchFileNames?.includes(".github/workflows/renovate.yml") &&
        r.matchDepNames?.includes("node") &&
        r.allowedVersions === "24",
    );
    expect(renovateNode).toBeTruthy();

    const postgres = renovate.packageRules?.find(
      (r) =>
        r.matchPackageNames?.includes("postgres") &&
        r.matchDatasources?.includes("docker") &&
        r.allowedVersions === "<19",
    );
    expect(postgres).toBeTruthy();
  });
});
