import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const ciPath = resolve(root, ".github/workflows/ci.yml");
const chartReleasePath = resolve(root, ".github/workflows/chart-release.yml");
const legacyReleasePath = resolve(root, ".github/workflows/release.yml");
const computeScript = resolve(root, "scripts/compute-next-version.sh");

describe("release on main", () => {
  const yaml = readFileSync(ciPath, "utf8");

  it("has no auto-on-main release.yml", () => {
    expect(existsSync(legacyReleasePath)).toBe(false);
  });

  it("has no chart-release.yml", () => {
    expect(existsSync(chartReleasePath)).toBe(false);
  });

  it("has compute-next-version.sh", () => {
    expect(existsSync(computeScript)).toBe(true);
  });

  it("ci.yml releases on push to main, not via v*.*.* tags", () => {
    expect(yaml).toMatch(/branches:\s*\n\s*-\s*main/);
    expect(yaml).toMatch(/workflow_dispatch:/);
    expect(yaml).not.toMatch(/tags:\s*\n\s*-\s*["']v\*\.\*\.\*["']/);
    expect(yaml).not.toMatch(/chart-\*\.\*\.\*/);
    expect(yaml).toMatch(/ghcr\.io/);
    expect(yaml).toMatch(/helm push/);
    expect(yaml).toMatch(/compute-next-version\.sh/);
    expect(yaml).toMatch(/gh release create/);
  });

  it("does not publish on pull_request", () => {
    expect(yaml).toMatch(/image-check:/);
    expect(yaml).toMatch(/push:\s*false/);
    // Release jobs are gated on version.outputs.release, never on pull_request alone
    expect(yaml).toMatch(
      /if:\s*needs\.version\.outputs\.release\s*==\s*'true'/,
    );
    expect(yaml).not.toMatch(/github\.ref_type\s*==\s*'tag'/);
    expect(yaml).not.toMatch(/startsWith\(github\.ref,\s*'refs\/tags\/v'\)/);
  });

  it("never cancels in-progress runs on main", () => {
    expect(yaml).toMatch(/group:\s*\$\{\{\s*github\.event_name\s*==\s*'pull_request'/);
    expect(yaml).toMatch(
      /cancel-in-progress:\s*\$\{\{\s*github\.event_name\s*==\s*'pull_request'\s*\}\}/,
    );
    expect(yaml).toMatch(/release-main/);
  });

  it("publishes in order version → image → chart → finalize", () => {
    expect(yaml).toMatch(/version:/);
    expect(yaml).toMatch(/image:[\s\S]*needs:\s*\[[^\]]*version/);
    expect(yaml).toMatch(/chart:[\s\S]*needs:\s*\[[^\]]*image/);
    expect(yaml).toMatch(/finalize:[\s\S]*needs:\s*\[[^\]]*chart/);
  });

  it("scopes contents: write to finalize only", () => {
    // Workflow-level default is contents: read
    expect(yaml).toMatch(/^permissions:\s*\n\s*contents:\s*read/m);
    // finalize job elevates
    expect(yaml).toMatch(/finalize:[\s\S]*permissions:[\s\S]*contents:\s*write/);
    // image and chart get packages: write
    expect(yaml).toMatch(/image:[\s\S]*packages:\s*write/);
    expect(yaml).toMatch(/chart:[\s\S]*packages:\s*write/);
  });

  it("skips identical artifacts and refuses overwrite", () => {
    expect(yaml).toMatch(/org\.opencontainers\.image\.revision/);
    expect(yaml).toMatch(/helm pull/);
    expect(yaml).toMatch(/sha256/);
    expect(yaml).not.toMatch(/--force/);
  });

  it("stamps chart version at package time", () => {
    expect(yaml).toMatch(/helm package[\s\S]*--version/);
    expect(yaml).toMatch(/--app-version/);
  });
});
